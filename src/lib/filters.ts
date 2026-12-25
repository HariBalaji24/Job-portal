import { creditFor } from "../collect/providers.ts";
import { BY_HAND } from "./by-hand.ts";
import { BRANCH_NAMES } from "./requirements.ts";
import { daysUntil, today } from "./format.ts";
import type { JobItem } from "./open-jobs.ts";
import { EMPLOYMENT, ROLES, WORK_MODES } from "./types.ts";

export const VIEWS = {
  all: "All jobs",
  freshers: "Freshers",
  onsite: "On-site freshers",
  batch: "My batch",
  internships: "Internships",
  remote: "Remote",
  drives: "Graduate programs",
  startups: "Startups",
  recent: "New this week",
} as const;
export type View = keyof typeof VIEWS;

export type Filters = {
  view: View;
  q: string;
  role: string;
  city: string;
  years: string;
  employment: string;
  mode: string;
  skill: string;
  type: string;
  company: string;
  batch: string;
  branch: string;
  salary: string;
  closing: "" | "soon" | "later" | "unknown";
  source: "" | "companies" | "feeds" | "me";
  posted: string;
  fit: "" | "eligible" | "unknown" | "all";
  sort: "" | "new" | "resume";
};

export const BATCHES = ["2025", "2026", "2027", "2028"];

const sourceOf = (provider: string) => (provider === BY_HAND ? "me" : creditFor(provider) ? "feeds" : "companies");

type Params = Record<string, string | string[] | undefined>;

/** Reads filters from the URL and ignores anything it does not know. */
export function parseFilters(params: Params): Filters {
  const get = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const oneOf = <T extends string>(key: string, allowed: readonly T[]) =>
    (allowed as readonly string[]).includes(get(key)) ? (get(key) as T) : ("" as const);
  return {
    view: Object.hasOwn(VIEWS, get("view")) ? (get("view") as View) : "all",
    q: get("q").slice(0, 200),
    role: oneOf("role", ROLES),
    city: get("city"),
    years: oneOf("years", ["0", "1", "2", "3"]),
    employment: oneOf("employment", EMPLOYMENT),
    mode: oneOf("mode", WORK_MODES),
    skill: get("skill"),
    type: get("type"),
    company: get("company"),
    batch: oneOf("batch", BATCHES),
    branch: oneOf("branch", BRANCH_NAMES),
    salary: oneOf("salary", ["stated"]),
    closing: oneOf("closing", ["soon", "later", "unknown"]),
    source: oneOf("source", ["companies", "feeds", "me"]),
    posted: oneOf("posted", ["1", "3", "7", "30"]),
    fit: oneOf("fit", ["eligible", "unknown", "all"]),
    sort: oneOf("sort", ["new", "resume"]),
  };
}

const DAY = 864e5;
export const postedTime = (job: JobItem) => (job.postedAt ?? job.firstSeenAt).getTime();

/** Soon means within 7 days. */
export const closing = (job: JobItem) => (!job.deadline ? "unknown" : daysUntil(job.deadline) <= 7 ? "soon" : "later");

/** Posted today or yesterday, Indian time. */
export const postedLately = (jobs: JobItem[]) => jobs.filter((j) => daysUntil(today(new Date(postedTime(j)))) >= -1);

/** The posting says freshers fit, or its title does and the text says nothing else. */
const forFreshers = (j: JobItem) => (j.minYears === null ? (j.openToFreshers || j.entryLabel) && j.verdict !== "Not eligible" : j.minYears === 0);

const inView: Record<View, (job: JobItem, now: number, gradYear: number | null) => boolean> = {
  all: () => true,
  freshers: forFreshers,
  // Many boards never say "on-site", so this is every job in a city that is not remote.
  onsite: (j) => forFreshers(j) && j.workMode !== "Remote" && j.cities.length > 0,
  batch: (j, _now, gradYear) => gradYear !== null && j.gradYears.includes(gradYear),
  internships: (j) => j.employment === "Internship",
  remote: (j) => j.workMode === "Remote",
  drives: (j) => j.graduateProgram,
  startups: (j) => j.companyType === "Startup",
  recent: (j, now) => now - postedTime(j) < 7 * DAY,
};

/** q is not handled here, because the database searches the full text. */
export function applyFilters(jobs: JobItem[], f: Filters, gradYear: number | null, now = Date.now()) {
  const matching = jobs.filter(
    (j) =>
      inView[f.view](j, now, gradYear) &&
      (!f.role || (j.roles as string[]).includes(f.role)) &&
      (!f.city || j.cities.includes(f.city)) &&
      (!f.years || j.minYears === null || j.minYears <= Number(f.years)) &&
      (!f.employment || j.employment === f.employment) &&
      (!f.mode || j.workMode === f.mode) &&
      (!f.skill || j.skills.includes(f.skill) || j.preferredSkills.includes(f.skill)) &&
      (!f.type || j.companyType === f.type) &&
      (!f.company || j.companyName === f.company) &&
      (!f.batch || j.gradYears.includes(Number(f.batch))) &&
      (!f.branch || j.branches.includes(f.branch)) &&
      (!f.salary || j.salary !== null) &&
      (!f.closing || closing(j) === f.closing) &&
      (!f.source || sourceOf(j.provider) === f.source) &&
      (!f.posted || now - postedTime(j) < Number(f.posted) * DAY),
  );
  const shown = matching.filter(
    (j) =>
      f.fit === "all" ||
      (f.fit === "eligible" ? j.verdict === "Eligible" : f.fit === "unknown" ? j.verdict === "Unknown" : j.verdict !== "Not eligible" || j.stretch),
  );
  // Jobs that ask for more than you have come last, whatever they score.
  const over = (j: JobItem) => Number(j.verdict === "Not eligible");
  shown.sort((a, b) =>
    f.sort === "new"
      ? postedTime(b) - postedTime(a)
      : over(a) - over(b) || (f.sort === "resume" && (b.closeness ?? 0) - (a.closeness ?? 0)) || b.score - a.score || postedTime(b) - postedTime(a),
  );
  return { shown, hidden: matching.length - shown.length };
}
