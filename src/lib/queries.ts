import { and, desc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { getDb } from "../db/index.ts";
import { applications, fetchRuns, jobs, profile, sources, statusHistory } from "../db/schema.ts";
import { eligibility, match, type Verdict } from "./match.ts";
import { EMPTY_PROFILE, type Profile, type Status } from "./types.ts";
import { requireUser } from "./user.ts";

// Every read goes through here, and every read checks the session first.

export async function getProfile(): Promise<Profile> {
  await requireUser();
  const [row] = await getDb().select().from(profile).limit(1);
  return { ...EMPTY_PROFILE, ...row?.data };
}

// Lists leave out the two large columns.
const omit = <T extends object, K extends keyof T>(from: T, ...keys: K[]) =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>;
const listColumns = omit(getTableColumns(jobs), "description", "search");

const listQuery = () =>
  getDb()
    .select({ ...listColumns, provider: sources.provider, companyType: sources.companyType, status: applications.status })
    .from(jobs)
    .innerJoin(sources, eq(sources.id, jobs.sourceId))
    .leftJoin(applications, eq(applications.jobId, jobs.id));

type Row = Awaited<ReturnType<typeof listQuery>>[number];
export type JobItem = Row & { verdict: Verdict; score: number; have: string[]; missing: string[] };

export function rank(row: Row, me: Profile): JobItem {
  const { score, have, missing } = match(row, me);
  return { ...row, verdict: eligibility(row, me).verdict, score, have, missing };
}

/** Open jobs, one per company, title and place. Companies often repost. */
export async function getJobs(me: Profile, q = ""): Promise<JobItem[]> {
  await requireUser();
  const rows = await listQuery().where(
    and(
      isNull(jobs.expiredAt),
      sql`(${jobs.deadline} is null or ${jobs.deadline} >= current_date)`,
      q ? sql`${jobs.search} @@ websearch_to_tsquery('english', ${q})` : undefined,
    ),
  );
  const unique = new Map<string, Row>();
  for (const row of rows) {
    const key = [row.companyName, row.title, ...row.cities.toSorted()].join("|").toLowerCase();
    const other = unique.get(key);
    const newer = !other || (row.postedAt ?? row.firstSeenAt) > (other.postedAt ?? other.firstSeenAt);
    // Never hide the copy you are tracking.
    if (!other || (row.status && !other.status) || (newer && !other.status)) unique.set(key, row);
  }
  return [...unique.values()].map((row) => rank(row, me));
}

export async function getJob(id: number) {
  await requireUser();
  if (!Number.isSafeInteger(id) || id < 1 || id > 2 ** 31 - 1) return null;
  const [row] = await getDb()
    .select({ ...listColumns, description: jobs.description, provider: sources.provider, companyType: sources.companyType, application: applications })
    .from(jobs)
    .innerJoin(sources, eq(sources.id, jobs.sourceId))
    .leftJoin(applications, eq(applications.jobId, jobs.id))
    .where(eq(jobs.id, id));
  return row ?? null;
}

export async function getApplications() {
  await requireUser();
  return getDb()
    .select({
      ...getTableColumns(applications),
      title: jobs.title,
      companyName: jobs.companyName,
      url: jobs.url,
      deadline: jobs.deadline,
      expiredAt: jobs.expiredAt,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .orderBy(desc(applications.updatedAt));
}
export type ApplicationItem = Awaited<ReturnType<typeof getApplications>>[number];

export async function getHistory(jobId: number): Promise<{ status: Status; at: Date }[]> {
  await requireUser();
  return getDb()
    .select({ status: statusHistory.status, at: statusHistory.at })
    .from(statusHistory)
    .where(eq(statusHistory.jobId, jobId))
    .orderBy(statusHistory.at);
}

export async function getSources() {
  await requireUser();
  const db = getDb();
  const [list, runs] = await Promise.all([
    db
      .select({
        ...getTableColumns(sources),
        open: sql<number>`(select count(*)::int from ${jobs} where ${jobs.sourceId} = ${sources.id} and ${jobs.expiredAt} is null)`,
      })
      .from(sources)
      .orderBy(sources.company),
    db
      .select({
        day: sql<string>`(${fetchRuns.startedAt} at time zone 'Asia/Kolkata')::date::text`,
        runs: sql<number>`count(*)::int`,
        failed: sql<number>`count(*) filter (where not ${fetchRuns.ok})::int`,
        added: sql<number>`sum(${fetchRuns.added})::int`,
        expired: sql<number>`sum(${fetchRuns.expired})::int`,
      })
      .from(fetchRuns)
      .groupBy(sql`1`)
      .orderBy(sql`1 desc`)
      .limit(7),
  ]);
  return { list, runs };
}
