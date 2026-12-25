import { and, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import { applications, jobs, sources } from "../db/schema.ts";
import { eligibility, match, type Verdict } from "./match.ts";
import type { Profile } from "./types.ts";

// No session check here, because the scheduler reads jobs too. Pages use queries.ts.

// Lists leave out the two large columns.
const omit = <T extends object, K extends keyof T>(from: T, ...keys: K[]) =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>;
export const listColumns = omit(getTableColumns(jobs), "description", "search");

const listQuery = (db: Db) =>
  db
    .select({ ...listColumns, provider: sources.provider, companyType: sources.companyType, status: applications.status })
    .from(jobs)
    .innerJoin(sources, eq(sources.id, jobs.sourceId))
    .leftJoin(applications, eq(applications.jobId, jobs.id));

type Row = Awaited<ReturnType<typeof listQuery>>[number];
export type JobItem = Row & { verdict: Verdict; score: number; have: string[]; missing: string[] };

function rank(row: Row, me: Profile): JobItem {
  const { score, have, missing } = match(row, me);
  return { ...row, verdict: eligibility(row, me).verdict, score, have, missing };
}

/** Open jobs, one per company, title and place. Companies often repost. */
export async function openJobs(db: Db, me: Profile, q = ""): Promise<JobItem[]> {
  const rows = await listQuery(db).where(
    and(
      isNull(jobs.expiredAt),
      sql`(${jobs.deadline} is null or ${jobs.deadline} >= (now() at time zone 'Asia/Kolkata')::date)`,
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
