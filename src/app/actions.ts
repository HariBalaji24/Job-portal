"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { collectAll, collectSource } from "@/collect/collect";
import { COMPANY_TYPES } from "@/collect/companies";
import { boardFromUrl } from "@/collect/providers";
import { getDb } from "@/db";
import { applications, profile, sources, statusHistory } from "@/db/schema";
import { ALL_CITIES } from "@/lib/extract";
import { today } from "@/lib/format";
import { COOKIE, createToken, isPassword, SESSION_DAYS } from "@/lib/session";
import { ALL_SKILLS } from "@/lib/skills";
import { ROLES, STATUSES, type Profile, type Status } from "@/lib/types";
import { requireUser } from "@/lib/user";

const refresh = () => revalidatePath("/", "layout");
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export async function login(_state: string | null, form: FormData): Promise<string | null> {
  if (!isPassword(String(form.get("password") ?? ""))) return "That password is not right. Check it and try again.";
  (await cookies()).set(COOKIE, createToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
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

export async function untrack(jobId: number) {
  await requireUser();
  await getDb().delete(applications).where(eq(applications.jobId, jobId));
  refresh();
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
    resume: str(form, "resume").slice(0, 50_000),
  };
  await getDb().insert(profile).values({ id: 1, data }).onConflictDoUpdate({ target: profile.id, set: { data } });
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
  const sum = (key: "added" | "expired") => results.reduce((n, r) => n + r[key], 0);
  const failed = results.filter((r) => !r.ok).length;
  return `Checked ${results.length} boards. ${sum("added")} new, ${sum("expired")} closed, ${failed} could not be read.`;
}
