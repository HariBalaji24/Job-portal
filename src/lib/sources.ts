import { classify, htmlToText } from "./classify.ts";
import { BOARDS, type Board } from "./companies.ts";
import { sampleJobs } from "./sample.ts";
import type { Job, JobFeed, RawJob } from "./types.ts";

const MAX_AGE_DAYS = 90;

type GreenhouseJob = {
  id: number;
  title: string;
  absolute_url: string;
  location?: { name?: string };
  content?: string;
  first_published?: string;
  updated_at: string;
};
type LeverJob = {
  id: string;
  text: string;
  hostedUrl: string;
  createdAt: number;
  workplaceType?: string;
  categories?: { location?: string; allLocations?: string[]; commitment?: string };
  descriptionPlain?: string;
  additionalPlain?: string;
  lists?: { text: string; content: string }[];
};
type AshbyJob = {
  id: string;
  title: string;
  jobUrl: string;
  publishedAt: string;
  location?: string;
  secondaryLocations?: { location: string }[];
  isRemote?: boolean | null;
  employmentType?: string;
  descriptionPlain?: string;
};

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.json() as Promise<T>;
}

async function fetchBoard({ provider, board, company }: Board): Promise<RawJob[]> {
  if (provider === "greenhouse") {
    const { jobs } = await getJson<{ jobs: GreenhouseJob[] }>(
      `https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`,
    );
    return jobs.map((j) => ({
      id: `gh-${board}-${j.id}`,
      title: j.title,
      company,
      url: j.absolute_url,
      location: j.location?.name ?? "",
      description: htmlToText(j.content ?? ""),
      postedAt: j.first_published ?? j.updated_at,
    }));
  }
  if (provider === "lever") {
    const jobs = await getJson<LeverJob[]>(`https://api.lever.co/v0/postings/${board}?mode=json`);
    return jobs.map((j) => ({
      id: `lv-${j.id}`,
      title: j.text,
      company,
      url: j.hostedUrl,
      location: (j.categories?.allLocations ?? [j.categories?.location ?? ""]).join("; "),
      description: [
        j.descriptionPlain,
        ...(j.lists ?? []).map((l) => `${l.text} ${htmlToText(l.content)}`),
        j.additionalPlain,
      ].join(" "),
      commitment: j.categories?.commitment,
      remote: j.workplaceType === "remote",
      postedAt: new Date(j.createdAt).toISOString(),
    }));
  }
  const { jobs } = await getJson<{ jobs: AshbyJob[] }>(
    `https://api.ashbyhq.com/posting-api/job-board/${board}`,
  );
  return jobs.map((j) => ({
    id: `as-${j.id}`,
    title: j.title,
    company,
    url: j.jobUrl,
    location: [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)].join("; "),
    description: j.descriptionPlain ?? "",
    commitment: j.employmentType,
    remote: j.isRemote ?? false,
    postedAt: j.publishedAt,
  }));
}

export async function getFeed(): Promise<JobFeed> {
  const now = Date.now();
  const results = await Promise.allSettled(BOARDS.map(fetchBoard));

  const jobs: Job[] = [];
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      console.warn(`[jobs] ${BOARDS[i].company} skipped: ${r.reason}`);
      return;
    }
    for (const raw of r.value) {
      const job = classify(raw);
      if (job && now - Date.parse(job.postedAt) < MAX_AGE_DAYS * 864e5) jobs.push(job);
    }
  });

  const fetchedAt = new Date(now).toISOString();
  if (results.every((r) => r.status === "rejected")) {
    // Samples only stand in during development and builds. On a running site,
    // throwing makes Next.js keep serving the last good page instead.
    const building = process.env.NEXT_PHASE === "phase-production-build";
    if (process.env.NODE_ENV === "production" && !building) {
      throw new Error("Every job board failed to respond");
    }
    return { jobs: sampleJobs(now), fetchedAt, sample: true };
  }

  jobs.sort((a, b) => b.postedAt.localeCompare(a.postedAt));
  return { jobs, fetchedAt, sample: false };
}
