"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { collectAll, collectSource } from "@/collect/collect";
import { COMPANY_TYPES } from "@/collect/companies";
import { boardFromUrl } from "@/collect/providers";
import { getDb } from "@/db";
import { applications, devices, events, jobs, profile, sessions, sources, statusHistory } from "@/db/schema";
import { addDevice, sendToAll } from "@/lib/alerts";
import { addByHand, BY_HAND, HAND_FIELDS, jobsFromCsv, problemWith, type HandJob } from "@/lib/by-hand";
import { rateOpenJobs } from "@/lib/closeness";
import { ALL_CITIES } from "@/lib/extract";
import { today } from "@/lib/format";
import { deviceName, signIn, WINDOW_MINUTES } from "@/lib/login";
import { COOKIE, SESSION_DAYS, sessionId } from "@/lib/session";
import { ANSWERS, type Answer } from "@/lib/match";
import { ALL_SKILLS } from "@/lib/skills";
import { ROLES, STATUSES, type Profile, type Status } from "@/lib/types";
import { requireUser } from "@/lib/user";

const refresh = () => revalidatePath("/", "layout");
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

const COOKIE_RULES = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" } as const;

export async function login(_state: string | null, form: FormData): Promise<string | null> {
  const from = await headers();
  // Vercel sets both headers itself, so a visitor cannot choose them.
  const address = from.get("x-real-ip") ?? from.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  // Nobody gets in while the tries cannot be counted.
  const result = await signIn(getDb(), String(form.get("password") ?? ""), address, deviceName(from.get("user-agent") ?? "")).catch((e) => {
    console.error(e);
    return null;
  });
  if (!result) return "The database cannot be reached right now. Try again in a few minutes.";
  if ("waitMinutes" in result || ("triesLeft" in result && result.triesLeft === 0)) {
    const minutes = "waitMinutes" in result ? result.waitMinutes : WINDOW_MINUTES;
    return `Too many wrong passwords. Wait ${minutes} ${minutes === 1 ? "minute" : "minutes"}, then try again.`;
  }
  if ("triesLeft" in result) {
    return `That password is not right. ${result.triesLeft} ${result.triesLeft === 1 ? "try" : "tries"} left.`;
  }
  (await cookies()).set(COOKIE, result.token, { ...COOKIE_RULES, maxAge: SESSION_DAYS * 86400 });
  redirect("/");
}

/** Ends the session in the database too, so a copied cookie stops working. */
export async function logout() {
  const jar = await cookies();
  const id = sessionId(jar.get(COOKIE)?.value);
  if (id) await getDb().delete(sessions).where(eq(sessions.id, id));
  // A "__Host-" cookie can only be removed with the same rules it was set with.
  jar.set(COOKIE, "", { ...COOKIE_RULES, maxAge: 0 });
  redirect("/login");
}

export async function signOutOthers() {
  const id = await requireUser();
  await getDb().delete(sessions).where(ne(sessions.id, id));
  refresh();
}

/** Starts tracking a job, or moves it to another status. */
export async function setStatus(jobId: number, status: Status) {
  await requireUser();
  if (!STATUSES.includes(status)) throw new Error("Unknown status");
  await getDb().transaction(async (tx) => {
    const [current] = await tx.select().from(applications).where(eq(applications.jobId, jobId));
    if (current?.status === status) return;
    const appliedOn = current?.appliedOn ?? (status === "Saved" ? null : today());
    await tx
      .insert(applications)
      .values({ jobId, status, appliedOn })
      .onConflictDoUpdate({ target: applications.jobId, set: { status, appliedOn, updatedAt: new Date() } });
    await tx.insert(statusHistory).values({ jobId, status });
  });
  refresh();
}

/** Records whether you can apply, or takes that back. */
export async function answerJob(jobId: number, answer: Answer | null) {
  await requireUser();
  if (answer !== null && !ANSWERS.includes(answer)) throw new Error("Unknown answer");
  await getDb().update(jobs).set({ myAnswer: answer }).where(eq(jobs.id, jobId));
  refresh();
}

export async function untrack(jobId: number) {
  await requireUser();
  const db = getDb();
  await db.delete(applications).where(eq(applications.jobId, jobId));
  // A job you added yourself exists only because you track it.
  const byHand = db.select({ id: sources.id }).from(sources).where(eq(sources.provider, BY_HAND));
  const gone = await db.delete(jobs).where(and(eq(jobs.id, jobId), inArray(jobs.sourceId, byHand))).returning({ id: jobs.id });
  refresh();
  if (gone.length) redirect("/applications");
}

export async function addJob(_state: string | null, form: FormData): Promise<string> {
  await requireUser();
  const job = Object.fromEntries(HAND_FIELDS.map((key) => [key, str(form, key)])) as HandJob;
  const problem = problemWith(job);
  if (problem) return `Not added: ${problem}.`;
  const { id } = await addByHand(getDb(), job);
  refresh();
  redirect(`/jobs/${id}`);
}

export async function importJobs(_state: string | null, form: FormData): Promise<string> {
  await requireUser();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return "Choose a CSV file first.";
  const list = jobsFromCsv(await file.text());
  if (typeof list === "string") return list;
  if (list.length > 300) return `That file has ${list.length} jobs. The most at one time is 300.`;
  let added = 0;
  let known = 0;
  const problems: string[] = [];
  for (const [i, job] of list.entries()) {
    const problem = problemWith(job);
    if (problem) problems.push(`job ${i + 1}: ${problem}`);
    else if ((await addByHand(getDb(), job)).isNew) added++;
    else known++;
  }
  refresh();
  return [
    `Added ${added}.`,
    known && `${known} already here, now saved.`,
    problems.length && `Skipped ${problems.length}: ${problems.slice(0, 5).join("; ")}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

export async function addEvent(_state: string | null, form: FormData): Promise<string> {
  await requireUser();
  const [day, title, link] = [str(form, "day"), str(form, "title").slice(0, 200), str(form, "link").slice(0, 2000)];
  if (!isDate(day) || !title) return "Enter a date and what happens on it.";
  if (link && !/^https?:\/\//i.test(link)) return "The link must start with https://.";
  await getDb().insert(events).values({ day, title, link });
  refresh();
  return "Added.";
}

export async function removeEvent(id: number) {
  await requireUser();
  await getDb().delete(events).where(eq(events.id, id));
  refresh();
}

/** Turns alerts on for one browser and sends the first one to it. */
export async function alertsOn(sub: PushSubscriptionJSON): Promise<boolean> {
  await requireUser();
  const { endpoint, keys } = sub;
  if (!endpoint?.startsWith("https://") || !keys?.p256dh || !keys.auth) throw new Error("Bad subscription");
  await addDevice(getDb(), { endpoint, p256dh: keys.p256dh, auth: keys.auth });
  refresh();
  return testAlert(endpoint);
}

export async function alertsOff(endpoint: string) {
  await requireUser();
  await getDb().delete(devices).where(eq(devices.endpoint, endpoint));
  refresh();
}

export async function testAlert(endpoint: string): Promise<boolean> {
  await requireUser();
  const db = getDb();
  const list = await db.select().from(devices).where(eq(devices.endpoint, endpoint));
  const sent = await sendToAll(db, list, { title: "Alerts are on", body: "New matching jobs and close dates will show up like this.", url: "/" });
  return sent > 0;
}

export async function saveApplication(jobId: number, form: FormData) {
  await requireUser();
  const day = (key: string) => (isDate(str(form, key)) ? str(form, key) : null);
  await getDb()
    .update(applications)
    .set({
      appliedOn: day("appliedOn"),
      nextStep: str(form, "nextStep").slice(0, 200),
      nextStepOn: day("nextStepOn"),
      notes: str(form, "notes").slice(0, 5000),
      updatedAt: new Date(),
    })
    .where(eq(applications.jobId, jobId));
  const status = str(form, "status") as Status;
  if (STATUSES.includes(status)) await setStatus(jobId, status);
  refresh();
}

/** Keeps the resume with the job, and saves the job if it is not tracked yet. */
export async function saveResume(jobId: number, resume: string) {
  await requireUser();
  const [tracked] = await getDb().select().from(applications).where(eq(applications.jobId, jobId));
  if (!tracked) await setStatus(jobId, "Saved");
  await getDb().update(applications).set({ resume: resume.slice(0, 50_000) }).where(eq(applications.jobId, jobId));
  refresh();
}

export async function saveProfile(_state: string | null, form: FormData): Promise<string> {
  await requireUser();
  const number = (key: string, min: number, max: number) => {
    const value = str(form, key);
    const n = Number(value);
    return value !== "" && n >= min && n <= max ? n : null;
  };
  const chosen = <T extends string>(key: string, allowed: readonly T[]) =>
    allowed.filter((option) => form.getAll(key).includes(option));
  const data: Profile = {
    name: str(form, "name").slice(0, 100),
    gradYear: number("gradYear", 2000, 2100),
    branch: str(form, "branch").slice(0, 50),
    cgpa: number("cgpa", 0, 10),
    activeBacklogs: number("activeBacklogs", 0, 99),
    years: number("years", 0, 50) ?? 0,
    stretchYears: number("stretchYears", 0, 50) ?? 2,
    skills: chosen("skills", ALL_SKILLS),
    roles: chosen("roles", ROLES),
    cities: chosen("cities", ALL_CITIES),
    openToRemote: form.get("openToRemote") === "on",
    alertScore: number("alertScore", 0, 100) ?? 70,
    resume: str(form, "resume").slice(0, 50_000),
    results: str(form, "results").slice(0, 2000),
  };
  const db = getDb();
  const [old] = await db.select().from(profile);
  await db.insert(profile).values({ id: 1, data }).onConflictDoUpdate({ target: profile.id, set: { data } });
  if (old?.data.resume !== data.resume) await rateOpenJobs(db);
  refresh();
  return "Saved. Every job has been scored again.";
}

export async function addSource(_state: string | null, form: FormData): Promise<string> {
  await requireUser();
  const board = boardFromUrl(str(form, "link"));
  if (!board) return "That link is not a supported job board. See the examples above.";
  const company = str(form, "company").slice(0, 100);
  if (!company) return "Enter the company name.";
  const type = COMPANY_TYPES.find((t) => t === str(form, "type")) ?? null;
  const db = getDb();
  const [source] = await db
    .insert(sources)
    .values({ ...board, company, companyType: type })
    .onConflictDoNothing()
    .returning();
  if (!source) return "You already have that board.";
  const result = await collectSource(db, source);
  if (!result.ok) {
    await db.delete(sources).where(eq(sources.id, source.id));
    return `Not added. The board could not be read: ${result.error}.`;
  }
  refresh();
  return `Added ${company}. ${result.received} openings read, ${result.kept} fit your kind of role.`;
}

export async function toggleSource(id: number, enabled: boolean) {
  await requireUser();
  await getDb().update(sources).set({ enabled }).where(eq(sources.id, id));
  refresh();
}

export async function refreshSources(): Promise<string> {
  await requireUser();
  const results = await collectAll(getDb());
  refresh();
  if (results.length === 0) return "Every board was checked in the last few minutes.";
  const sum = (key: "added" | "expired") => results.reduce((n, r) => n + r[key], 0);
  const failed = results.filter((r) => !r.ok).length;
  return `Checked ${results.length} boards. ${sum("added")} new, ${sum("expired")} closed, ${failed} could not be read.`;
}
