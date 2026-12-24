import type { Job } from "./types.ts";

export const hoursBetween = (from: string, to: string) =>
  Math.max(0, (Date.parse(to) - Date.parse(from)) / 36e5);

export function ageLabel(hours: number): string {
  if (hours < 1) return "Just posted";
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

export function placeLabel(job: Job): string {
  const places = job.cities.length ? job.cities.join(", ") : "India";
  return job.remote ? `Remote, ${places}` : places;
}

export function levelLabel(job: Job): string {
  if (job.internship) return "Internship";
  if (!job.yearsStated) return "Entry level";
  if (job.minYears === 0) return "Freshers can apply";
  return `${job.minYears}+ ${job.minYears === 1 ? "year" : "years"}`;
}
