import { htmlToText } from "../lib/extract.ts";
import type { RawJob, WorkMode } from "../lib/types.ts";

type Provider = {
  label: string;
  /** Reads the board name out of a careers page link. */
  tokenFrom: (url: URL) => string | null;
  /**
   * True when a response lists every open job, so a job missing from it has
   * closed. Feeds that send only the latest jobs must say false.
   */
  complete: boolean;
  fetch: (token: string, company: string) => Promise<RawJob[]>;
};

const TRIES = 3;

async function getJson<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    let failure: string;
    let wait = attempt * 1000;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(30_000),
        headers: { accept: "application/json", "user-agent": "career-radar (personal job search)" },
      });
      if (res.ok) return (await res.json()) as T;
      failure = `HTTP ${res.status}`;
      // Only rate limits and server errors are worth another try.
      if (res.status !== 429 && res.status < 500) throw Object.assign(new Error(failure), { final: true });
      wait = Math.min(Number(res.headers.get("retry-after")) * 1000 || wait, 15_000);
    } catch (e) {
      if ((e as { final?: boolean }).final) throw e;
      const cause = (e as { cause?: { code?: string } }).cause?.code;
      failure = `${(e as Error).message}${cause ? ` (${cause})` : ""}`;
    }
    if (attempt === TRIES) throw new Error(failure);
    await new Promise((r) => setTimeout(r, wait));
  }
}

function listOf<T>(value: T[] | undefined): T[] {
  // An unexpected shape must count as a failed fetch, never as "no jobs".
  if (!Array.isArray(value)) throw new Error("Unexpected response shape");
  return value;
}

const iso = (value: string | number | null | undefined) => {
  const time = value ? new Date(value) : null;
  return time && !Number.isNaN(time.getTime()) ? time.toISOString() : null;
};

const firstSegment = (url: URL) => url.pathname.split("/").filter(Boolean)[0] ?? null;

const modeOf = (value: string | null | undefined): WorkMode | undefined =>
  /remote/i.test(value ?? "") ? "Remote" : /hybrid/i.test(value ?? "") ? "Hybrid" : /on-?\s?site/i.test(value ?? "") ? "On-site" : undefined;

export const PROVIDERS = {
  greenhouse: {
    label: "Greenhouse",
    complete: true,
    tokenFrom: (url) =>
      /(^|\.)greenhouse\.io$/.test(url.hostname) ? (url.searchParams.get("for") ?? firstSegment(url)) : null,
    async fetch(token, company) {
      const data = await getJson<{
        jobs: {
          id: number;
          title: string;
          absolute_url: string;
          location?: { name?: string };
          content?: string;
          first_published?: string;
          updated_at?: string;
        }[];
      }>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`);
      return listOf(data.jobs).map((j) => ({
        externalId: String(j.id),
        title: j.title,
        company,
        url: j.absolute_url,
        location: j.location?.name ?? "",
        description: htmlToText(j.content ?? ""),
        postedAt: iso(j.first_published ?? j.updated_at),
      }));
    },
  },
  lever: {
    label: "Lever",
    complete: true,
    tokenFrom: (url) => (url.hostname === "jobs.lever.co" ? firstSegment(url) : null),
    async fetch(token, company) {
      const data = await getJson<
        {
          id: string;
          text: string;
          hostedUrl: string;
          createdAt: number;
          workplaceType?: string;
          categories?: { location?: string; allLocations?: string[]; commitment?: string };
          descriptionPlain?: string;
          additionalPlain?: string;
          lists?: { text: string; content: string }[];
          salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
        }[]
      >(`https://api.lever.co/v0/postings/${encodeURIComponent(token)}?mode=json`);
      return listOf(data).map((j) => ({
        externalId: j.id,
        title: j.text,
        company,
        url: j.hostedUrl,
        location: (j.categories?.allLocations ?? [j.categories?.location ?? ""]).join("; "),
        description: [
          j.descriptionPlain,
          ...(j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`),
          j.additionalPlain,
        ]
          .filter(Boolean)
          .join("\n\n"),
        commitment: j.categories?.commitment,
        workMode: modeOf(j.workplaceType),
        salary: j.salaryRange?.min
          ? `${j.salaryRange.currency ?? ""} ${j.salaryRange.min.toLocaleString("en-IN")} to ${(j.salaryRange.max ?? j.salaryRange.min).toLocaleString("en-IN")}`.trim()
          : undefined,
        postedAt: iso(j.createdAt),
      }));
    },
  },
  ashby: {
    label: "Ashby",
    complete: true,
    tokenFrom: (url) => (url.hostname === "jobs.ashbyhq.com" ? firstSegment(url) : null),
    async fetch(token, company) {
      const data = await getJson<{
        jobs: {
          id: string;
          title: string;
          jobUrl: string;
          publishedAt?: string;
          location?: string;
          secondaryLocations?: { location: string }[];
          isRemote?: boolean | null;
          workplaceType?: string | null;
          employmentType?: string;
          descriptionPlain?: string;
          compensation?: { compensationTierSummary?: string | null };
        }[];
      }>(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}?includeCompensation=true`);
      return listOf(data.jobs).map((j) => ({
        externalId: j.id,
        title: j.title,
        company,
        url: j.jobUrl,
        location: [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)].filter(Boolean).join("; "),
        description: j.descriptionPlain ?? "",
        commitment: j.employmentType,
        workMode: modeOf(j.workplaceType) ?? (j.isRemote ? "Remote" : undefined),
        salary: j.compensation?.compensationTierSummary ?? undefined,
        postedAt: iso(j.publishedAt),
      }));
    },
  },
} satisfies Record<string, Provider>;

export type ProviderName = keyof typeof PROVIDERS;
export const isProvider = (name: string): name is ProviderName => Object.hasOwn(PROVIDERS, name);

/** Turns a careers page link into a provider and board name. */
export function boardFromUrl(link: string): { provider: ProviderName; token: string } | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  for (const [provider, p] of Object.entries(PROVIDERS)) {
    const token = p.tokenFrom(url);
    if (token) return { provider: provider as ProviderName, token };
  }
  return null;
}
