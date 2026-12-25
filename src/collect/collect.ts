import { and, eq, gt, gte, inArray, isNull, lt, max, or, sql } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import { applications, fetchRuns, jobs, sources } from "../db/schema.ts";
import { rater } from "../lib/closeness.ts";
import { extract, placed } from "../lib/extract.ts";
import type { RawJob } from "../lib/types.ts";
import { COMPANIES } from "./companies.ts";
import { isProvider, keepDays, PROVIDERS } from "./providers.ts";

const MAX_DESCRIPTION = 20_000;
/** Boards leave some posts up for years. Older than this is treated as closed. */
const MAX_AGE = 365 * 864e5;

export type RunResult = {
  source: string;
  ok: boolean;
  received: number;
  kept: number;
  added: number;
  expired: number;
  error: string | null;
};

type Source = typeof sources.$inferSelect;
type Fetcher = (source: Source) => Promise<{ jobs: RawJob[]; keepDays?: number }>;

const fetchSource: Fetcher = async (source) => {
  if (!isProvider(source.provider)) throw new Error(`Unknown provider "${source.provider}"`);
  return { jobs: await PROVIDERS[source.provider].fetch(source.token, source.company), keepDays: keepDays(source.provider) };
};

/** Columns an existing row takes from the new posting. */
const REFRESHED = [
  "title", "companyName", "url", "location", "description", "roles", "employment", "workMode", "cities",
  "graduateProgram", "minYears", "maxYears", "preferredYears", "openToFreshers", "entryLabel", "level", "skills", "preferredSkills", "gradYears", "branches",
  "openToRelatedBranches", "branchesOnly", "minCgpa", "noBacklogs", "topCollegesOnly", "higherDegree", "finishedDegree", "onlyIn", "joinsNow", "evidence", "salary", "deadline", "closeness",
  "postedAt",
] as const;

async function store(db: Db, source: Source, raws: RawJob[], keepFor?: number) {
  const rows = new Map<string, typeof jobs.$inferInsert>();
  const rate = await rater(db);
  for (const { description, ...rest } of raws) {
    // Postgres cannot hold NUL characters.
    const raw = placed({ ...rest, description: description.replaceAll("\0", "").slice(0, MAX_DESCRIPTION) });
    const facts = extract(raw);
    if (!facts || !/^https?:\/\//.test(raw.url)) continue;
    if (raw.postedAt && Date.now() - Date.parse(raw.postedAt) > MAX_AGE) continue;
    const text = { title: raw.title.trim(), description: raw.description };
    rows.set(raw.externalId, {
      ...facts,
      ...text,
      closeness: rate(text),
      sourceId: source.id,
      externalId: raw.externalId,
      companyName: raw.company,
      url: raw.url,
      location: raw.location,
      postedAt: raw.postedAt ? new Date(raw.postedAt) : null,
    });
  }

  return db.transaction(async (tx) => {
    let added = 0;
    const values = [...rows.values()];
    for (let i = 0; i < values.length; i += 100) {
      const written = await tx
        .insert(jobs)
        .values(values.slice(i, i + 100))
        .onConflictDoUpdate({
          target: [jobs.sourceId, jobs.externalId],
          set: {
            ...Object.fromEntries(REFRESHED.map((key) => [key, sql.raw(`excluded."${jobs[key].name}"`)])),
            lastVerifiedAt: sql`now()`,
            missedRuns: 0,
            expiredAt: null,
          },
        })
        .returning({ isNew: sql<boolean>`(xmax = 0)` });
      added += written.filter((r) => r.isNew).length;
    }

    const open = and(eq(jobs.sourceId, source.id), isNull(jobs.expiredAt));
    const listed = new Set(raws.map((raw) => raw.externalId));
    const before = await tx.select({ id: jobs.id, externalId: jobs.externalId }).from(jobs).where(open);

    // Still listed, but it no longer fits: closed now, unless you track it.
    const refused = before.filter((j) => listed.has(j.externalId) && !rows.has(j.externalId)).map((j) => j.id);
    const dropped = await tx
      .update(jobs)
      .set({
        lastVerifiedAt: sql`now()`,
        missedRuns: 0,
        expiredAt: sql`case when exists (select 1 from ${applications} where ${applications.jobId} = ${jobs.id}) then null else now() end`,
      })
      .where(inArray(jobs.id, refused))
      .returning({ expiredAt: jobs.expiredAt });

    let closed;
    if (keepFor === undefined) {
      // Closed after two full responses in a row without it.
      const gone = before.filter((j) => !listed.has(j.externalId)).map((j) => j.id);
      await tx.update(jobs).set({ missedRuns: sql`${jobs.missedRuns} + 1` }).where(inArray(jobs.id, gone));
      // The time limit covers two checks that run minutes apart.
      closed = and(gte(jobs.missedRuns, 2), lt(jobs.lastVerifiedAt, sql`now() - interval '5 hours'`));
    } else {
      closed = lt(jobs.lastVerifiedAt, sql`now() - make_interval(days => ${keepFor}::int)`);
    }
    const expired = await tx
      .update(jobs)
      .set({ expiredAt: sql`now()` })
      .where(and(open, closed))
      .returning({ id: jobs.id });
    return { kept: values.length, added, expired: expired.length + dropped.filter((j) => j.expiredAt).length };
  });
}

/** Days a job stays after a board sent far fewer openings than usual. */
const KEEP_AFTER_SHORT_ANSWER = 2;

/** A board that suddenly sends nothing, or less than half, is more often broken than empty. */
async function looksCutShort(db: Db, source: Source, received: number) {
  const [{ usual }] = await db
    .select({ usual: max(fetchRuns.received) })
    .from(fetchRuns)
    .where(and(eq(fetchRuns.sourceId, source.id), eq(fetchRuns.ok, true), gt(fetchRuns.startedAt, sql`now() - make_interval(days => ${KEEP_AFTER_SHORT_ANSWER}::int)`)));
  return usual !== null && (received === 0 ? usual > 0 : usual >= 10 && received < usual / 2);
}

const emptyResult = (source: Source): RunResult => ({
  source: source.company, ok: false, received: 0, kept: 0, added: 0, expired: 0, error: null,
});

export async function collectSource(db: Db, source: Source, fetcher: Fetcher = fetchSource): Promise<RunResult> {
  const started = Date.now();
  const result = emptyResult(source);
  try {
    const { jobs: raws, keepDays } = await fetcher(source);
    result.received = raws.length;
    const short = keepDays === undefined && (await looksCutShort(db, source, raws.length));
    Object.assign(result, await store(db, source, raws, short ? KEEP_AFTER_SHORT_ANSWER : keepDays), { ok: true });
    if (short) result.error = `Far fewer openings than usual came back, so missing jobs stay open for ${KEEP_AFTER_SHORT_ANSWER} days.`;
  } catch (e) {
    result.error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  }
  try {
    // Drizzle ignores the extra "source" name.
    await db.insert(fetchRuns).values({ ...result, sourceId: source.id, startedAt: new Date(started), ms: Date.now() - started });
    await db
      .update(sources)
      .set(
        result.ok
          ? { lastSuccessAt: new Date(), lastError: null, failures: 0 }
          : { lastError: result.error, failures: sql`${sources.failures} + 1` },
      )
      .where(eq(sources.id, source.id));
  } catch (e) {
    // The database went away. The other boards still get their turn.
    result.ok = false;
    result.error ??= (e instanceof Error ? e.message : String(e)).slice(0, 300);
  }
  return result;
}

/** A board that another collection started this recently is left alone. */
const CLAIM_MINUTES = 5;

/** True for one caller at a time, so two collections never read the same board twice. */
async function claim(db: Db, source: Source) {
  const free = or(isNull(sources.lastStartedAt), lt(sources.lastStartedAt, sql`now() - make_interval(mins => ${CLAIM_MINUTES}::int)`));
  const mine = await db.update(sources).set({ lastStartedAt: sql`now()` }).where(and(eq(sources.id, source.id), free)).returning({ id: sources.id });
  return mine.length > 0;
}

/** Reads every board that is on. Boards that were just read are skipped, so the list can be shorter. */
export async function collectAll(db: Db, onResult?: (r: RunResult) => void): Promise<RunResult[]> {
  // Adds companies that are new in the code. Ones you paused stay paused.
  await db
    .insert(sources)
    .values(COMPANIES.map(([provider, token, company, companyType]) => ({ provider, token, company, companyType })))
    .onConflictDoNothing();
  const queue = await db.select().from(sources).where(eq(sources.enabled, true)).orderBy(sources.id);
  const results: RunResult[] = [];
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const result = await claim(db, next).then(
          (mine) => (mine ? collectSource(db, next) : null),
          (e) => ({ ...emptyResult(next), error: String(e).slice(0, 300) }),
        );
        if (!result) continue;
        results.push(result);
        onResult?.(result);
      }
    }),
  );
  await db.delete(fetchRuns).where(lt(fetchRuns.startedAt, sql`now() - interval '30 days'`));
  return results;
}
