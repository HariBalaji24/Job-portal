import { and, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import { applications, jobs, sources } from "../db/schema.ts";
import { eligibility, match, type Check, type Verdict } from "./match.ts";
import type { Profile } from "./types.ts";

// No session check here, because the scheduler reads jobs too. Pages use queries.ts.

// Lists leave out the large columns.
const omit = <T extends object, K extends keyof T>(from: T, ...keys: K[]) =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>;
export const listColumns = omit(getTableColumns(jobs), "description", "search", "evidence");

const listQuery = (db: Db) =>
  db
    // The hash finds one posting that a group lists under each of its brands.
    .select({ ...listColumns, text: sql<string | null>`case when length(${jobs.description}) > 200 then md5(${jobs.description}) end`, provider: sources.provider, companyType: sources.companyType, status: applications.status })
    .from(jobs)
    .innerJoin(sources, eq(sources.id, jobs.sourceId))
    .leftJoin(applications, eq(applications.jobId, jobs.id));

type Row = Awaited<ReturnType<typeof listQuery>>[number];
export type JobItem = Row & {
  verdict: Verdict; stretch: boolean; score: number; have: string[]; missing: string[];
  /** The rule that keeps the job from being "Eligible". */
  reason: Pick<Check, "label" | "asks"> | null;
};

function rank(row: Row, me: Profile): JobItem {
  const { score, have, missing } = match(row, me);
  const { verdict, stretch, checks } = eligibility(row, me);
  const reason = row.myAnswer ? null : checks.find((c) => c.verdict === verdict && verdict !== "Eligible");
  return { ...row, verdict, stretch, reason: reason ? { label: reason.label, asks: reason.asks } : null, score, have, missing };
}

/** Open jobs, one per company, title and place, because companies often repost. */
export async function openJobs(db: Db, me: Profile, q = ""): Promise<JobItem[]> {
  const rows = await listQuery(db).where(
    and(
      isNull(jobs.expiredAt),
      sql`(${jobs.deadline} is null or ${jobs.deadline} >= (now() at time zone 'Asia/Kolkata')::date)`,
      q ? sql`${jobs.search} @@ websearch_to_tsquery('english', ${q})` : undefined,
    ),
  );
  const place = (row: Row) => [row.title, ...row.cities.toSorted()].join("|").toLowerCase();
  const reposts = onePer(rows, (row) => `${row.companyName.toLowerCase()}|${place(row)}`);
  return onePer(reposts, (row) => (row.text ? `${row.text}|${place(row)}` : String(row.id))).map((row) => rank(row, me));
}

/** Keeps the newest of each group, but never hides the one you track or gave an answer for. */
function onePer(rows: Row[], keyOf: (row: Row) => string): Row[] {
  const kept = new Map<string, Row>();
  for (const row of rows) {
    const other = kept.get(keyOf(row));
    const newer = !other || (row.postedAt ?? row.firstSeenAt) > (other.postedAt ?? other.firstSeenAt);
    const yours = (r: Row) => Number(r.status !== null) * 2 + Number(r.myAnswer !== null);
    if (!other || yours(row) > yours(other) || (newer && yours(row) === yours(other))) kept.set(keyOf(row), row);
  }
  return [...kept.values()];
}

export const trackedJobs = (db: Db) =>
  db
    .select({
      ...getTableColumns(applications),
      title: jobs.title,
      companyName: jobs.companyName,
      url: jobs.url,
      deadline: jobs.deadline,
      expiredAt: jobs.expiredAt,
      provider: sources.provider,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(sources, eq(sources.id, jobs.sourceId));
export type ApplicationItem = Awaited<ReturnType<typeof trackedJobs>>[number];
