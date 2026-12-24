export const CATEGORIES = [
  "Software",
  "Data and AI",
  "Design",
  "Product",
  "Marketing and sales",
  "Business",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Job = {
  id: string;
  title: string;
  company: string;
  url: string | null; // null only for sample listings
  cities: string[];
  remote: boolean;
  internship: boolean;
  /** Fewest years asked for. 0 means freshers can apply. */
  minYears: number;
  /** False when the level was read from the title, not from stated years. */
  yearsStated: boolean;
  category: Category;
  skills: string[];
  postedAt: string;
};

export type JobFeed = {
  jobs: Job[];
  fetchedAt: string;
  sample: boolean;
};

/** What each job board gives us before we classify it. */
export type RawJob = {
  id: string;
  title: string;
  company: string;
  url: string;
  location: string;
  description: string;
  commitment?: string;
  remote?: boolean;
  postedAt: string;
};
