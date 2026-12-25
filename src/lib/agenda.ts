import type { events } from "../db/schema.ts";
import type { ApplicationItem } from "./open-jobs.ts";

/** Days of silence after applying before a follow-up is worth sending. */
export const FOLLOW_UP_DAYS = 10;

export type AgendaItem = { key: string; day: string; text: string; href: string | null; kind: "step" | "deadline" | "follow-up" | "event" };

export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

/** Every date that matters, past and future, earliest first. */
export function agenda(tracked: ApplicationItem[], own: (typeof events.$inferSelect)[]): AgendaItem[] {
  const items: AgendaItem[] = own.map((e) => ({ key: `e${e.id}`, day: e.day, text: e.title, href: e.link || null, kind: "event" }));
  for (const a of tracked) {
    const what = `${a.title} at ${a.companyName}`;
    const href = `/jobs/${a.jobId}`;
    if (a.nextStepOn) items.push({ key: `n${a.jobId}`, day: a.nextStepOn, text: `${a.nextStep || a.status}: ${what}`, href, kind: "step" });
    if (a.status === "Saved" && a.deadline && !a.expiredAt) {
      items.push({ key: `d${a.jobId}`, day: a.deadline, text: `Applications close: ${what}`, href, kind: "deadline" });
    }
    if (a.status === "Applied" && a.appliedOn && !a.nextStepOn) {
      items.push({ key: `f${a.jobId}`, day: addDays(a.appliedOn, FOLLOW_UP_DAYS), text: `Follow up: ${what}`, href, kind: "follow-up" });
    }
  }
  return items.sort((a, b) => a.day.localeCompare(b.day));
}
