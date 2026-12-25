import { desc, eq, getTableColumns, ne, sql } from "drizzle-orm";
import { getDb } from "../db/index.ts";
import { applications, devices, events, fetchRuns, jobs, profile, sessions, sources, statusHistory } from "../db/schema.ts";
import { alertState } from "./alerts.ts";
import { BY_HAND } from "./by-hand.ts";
import { listColumns, openJobs, trackedJobs, type JobItem } from "./open-jobs.ts";
import { EMPTY_PROFILE, type Profile, type Status } from "./types.ts";
import { requireUser } from "./user.ts";

// Every read goes through here, and every read checks the session first.

export async function getProfile(): Promise<Profile> {
  await requireUser();
  const [row] = await getDb().select().from(profile).limit(1);
  return { ...EMPTY_PROFILE, ...row?.data };
}

export async function getJobs(me: Profile, q = ""): Promise<JobItem[]> {
  await requireUser();
  return openJobs(getDb(), me, q);
}

export async function getJob(id: number) {
  await requireUser();
  if (!Number.isSafeInteger(id) || id < 1 || id > 2 ** 31 - 1) return null;
  const [row] = await getDb()
    .select({ ...listColumns, description: jobs.description, evidence: jobs.evidence, provider: sources.provider, companyType: sources.companyType, application: applications })
    .from(jobs)
    .innerJoin(sources, eq(sources.id, jobs.sourceId))
    .leftJoin(applications, eq(applications.jobId, jobs.id))
    .where(eq(jobs.id, id));
  return row ?? null;
}

export async function getApplications() {
  await requireUser();
  return trackedJobs(getDb()).orderBy(desc(applications.updatedAt));
}

export async function getEvents() {
  await requireUser();
  return getDb().select().from(events).orderBy(events.day);
}

/** The public signing key, and the devices that get alerts. */
export async function getAlertSetup() {
  await requireUser();
  const db = getDb();
  const [state, list] = await Promise.all([alertState(db), db.select({ endpoint: devices.endpoint }).from(devices)]);
  return { publicKey: state.publicKey, endpoints: list.map((d) => d.endpoint) };
}

/** The devices that are signed in, this one first. */
export async function getSessions() {
  const current = await requireUser();
  const list = await getDb().select().from(sessions).orderBy(desc(sessions.createdAt));
  return list.map((s) => ({ ...s, here: s.id === current })).sort((a, b) => Number(b.here) - Number(a.here));
}

/** Every status change, for the Stats page. */
export async function getAllHistory() {
  await requireUser();
  return getDb().select().from(statusHistory);
}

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
        // Reposts count once, as in the job list. The names are written out, because
        // Drizzle shortens them here and "id" would mean the job's own.
        open: sql<number>`(select count(distinct (lower(jobs.title), jobs.cities))::int from jobs where jobs.source_id = sources.id and jobs.expired_at is null)`,
      })
      .from(sources)
      .where(ne(sources.provider, BY_HAND))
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
