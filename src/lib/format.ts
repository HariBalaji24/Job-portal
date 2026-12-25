const IST = "Asia/Kolkata";

/** Today's date in India as YYYY-MM-DD. */
export const today = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: IST }).format(now);

export const shortDate = (value: Date | string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(
    // A plain date has no time zone, so noon keeps it on the same day.
    typeof value === "string" ? new Date(`${value}T12:00:00+05:30`) : value,
  );

/** Whole days from today to a YYYY-MM-DD date. Negative when it has passed. */
export const daysUntil = (day: string, from = today()) => Math.round((Date.parse(day) - Date.parse(from)) / 864e5);

export function ago(date: Date, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 6e4));
  if (minutes < 60) return minutes < 2 ? "just now" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 60) return days === 1 ? "yesterday" : `${days} days ago`;
  return `${Math.floor(days / 30)} months ago`;
}

export function inDays(day: string, from = today()) {
  const n = daysUntil(day, from);
  if (n < 0) return n === -1 ? "yesterday" : `${-n} days ago`;
  return n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
}

/** "0 to 2 years", "2+ years" or "6 months". */
export function yearsLabel(min: number, max: number | null) {
  const count = (n: number) => (n > 0 && n < 1 ? `${Math.round(n * 12)} months` : `${n} ${n === 1 ? "year" : "years"}`);
  if (max === null) return min === 0 ? "No experience needed" : min < 1 ? count(min) : count(min).replace(" ", "+ ");
  if (min === 0) return `Up to ${count(max)}`;
  return min < 1 || max < 1 ? `${count(min)} to ${count(max)}` : `${min} to ${count(max)}`;
}

export function experienceLabel(job: {
  employment: string; minYears: number | null; maxYears: number | null; preferredYears: number | null; openToFreshers: boolean;
}) {
  if (job.employment === "Internship") return "Internship";
  if (job.minYears !== null) return yearsLabel(job.minYears, job.maxYears);
  if (job.openToFreshers) return "Open to freshers";
  if (job.preferredYears) return `${yearsLabel(job.preferredYears, null)} preferred`;
  return "Experience not stated";
}

/** Where the company's board files the job, when its own text names another place. See placed() in extract.ts. */
export const listedAs = (location: string) => / \(listed as (.+)\)$/.exec(location)?.[1] ?? null;

export function placeLabel(job: { cities: string[]; workMode: string | null; location: string }) {
  const place = job.cities.length ? job.cities.join(", ") : /india/i.test(job.location) ? "India" : "Anywhere";
  return job.workMode ? `${place} (${job.workMode.toLowerCase()})` : place;
}
