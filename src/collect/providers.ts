import { extract, htmlToText } from "../lib/extract.ts";
import { today } from "../lib/format.ts";
import type { RawJob, WorkMode } from "../lib/types.ts";

type Provider = {
  label: string;
  /** Reads the board name out of a careers page link. Job feeds have none. */
  tokenFrom?: (url: URL) => string | null;
  /**
   * Unset when a response lists every open job, so a job missing from it has
   * closed. A feed that sends only some jobs sets how many days a job stays
   * listed after it was last seen.
   */
  keepDays?: number;
  /** The feed's terms ask for its name and a link back wherever a job shows. */
  credit?: string;
  fetch: (token: string, company: string) => Promise<RawJob[]>;
};

const TRIES = 3;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function request<T>(url: string, accept: string, read: (res: Response) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    let failure: string;
    let wait = attempt * 1000;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(30_000),
        headers: { accept, "user-agent": "career-radar (personal job search)" },
      });
      if (res.ok) return await read(res);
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
    await sleep(wait);
  }
}

const getJson = <T>(url: string) => request<T>(url, "application/json", (res) => res.json());
const getPage = (url: string) => request(url, "text/html", (res) => res.text());

/** Runs up to `limit` tasks at a time. Any failure fails the whole fetch. */
async function mapLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await task(items[i]);
      }
    }),
  );
  return results;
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

/** The day in India. */
const dayOf = (value: string | number | null | undefined) => {
  const time = iso(value);
  return time && today(new Date(time));
};

/** Career sites write "0 - 1", "2+ Years" or "Fresher". Only bare numbers need the word "years". */
const experienceLine = (value: string | null | undefined) => {
  const text = value?.trim();
  return text ? `Experience: ${text}${/^[\d\s.+–-]+$|^\d+ to \d+$/.test(text) ? " years" : ""}\n\n` : "";
};
/** The level the company chose for the job. See LABEL in requirements.ts. */
const levelLine = (value: string | null | undefined) => (value && !/not applicable/i.test(value) ? `Job level: ${value}.\n\n` : "");
const isEntry = (value: string | null | undefined) => /^\s*0|fresher/i.test(value ?? "");

/**
 * Pay in rupees. Jobs in India often carry a range for another country, so other
 * currencies are left out. So are amounts under 1,000, which are typing mistakes.
 */
const rupees = (ranges: { min?: number; max?: number; currency?: string }[] = [], per = "") => {
  const pay = ranges.find((r) => r.currency === "INR" && (r.min ?? 0) >= 1000);
  return pay && `INR ${[...new Set([pay.min!, pay.max ?? pay.min!])].map((n) => n.toLocaleString("en-IN")).join(" to ")}${per}`;
};

const firstSegment = (url: URL) => url.pathname.split("/").filter(Boolean)[0] ?? null;

const unescapeHtml = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

/** Undoes the escapes of a JavaScript string, such as \x22 and \-. */
const unescapeJs = (s: string) =>
  s.replace(/\\(?:x([0-9a-f]{2})|u([0-9a-f]{4})|(.))/gi, (_, x, u, char) =>
    char ? ({ n: "\n", r: "\r", t: "\t" }[char as string] ?? char) : String.fromCharCode(parseInt(x ?? u, 16)),
  );

const modeOf = (value: string | null | undefined): WorkMode | undefined =>
  /remote/i.test(value ?? "")
    ? "Remote"
    : /hybrid/i.test(value ?? "")
      ? "Hybrid"
      : /on-?\s?site/i.test(value ?? "")
        ? "On-site"
        : undefined;

/**
 * CynLr's Ashby posts only link to its own site. That site keeps all roles as data in
 * one page: the id of the Ashby post, the requirements, and whether the role is still open.
 */
async function cynlrRoles() {
  type Role = { ashbyJobPostingId?: string; active: boolean; experienceRequired?: boolean; keyRoleRequirements?: string };
  const page = await getPage("https://www.cynlr.com/careers");
  const data = [...page.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1]) as string).join("");
  const roles = [...data.matchAll(/\{"role":(\{.*?\}),"location":/g)].map((m) => JSON.parse(m[1]) as Role);
  if (!roles.length) throw new Error("No role list in the page");
  // A role holds "$1c" when its text sits further on as "1c:T<bytes in hex>,<text>".
  const textOf = (value = "") => {
    const row = /^\$[0-9a-f]+$/.test(value) && data.match(new RegExp(`(?:^|\\W)${value.slice(1)}:T([0-9a-f]+),`));
    return row ? Buffer.from(data.slice(row.index! + row[0].length)).subarray(0, parseInt(row[1], 16)).toString() : value;
  };
  return new Map(
    roles.map((r) => [r.ashbyJobPostingId, { open: r.active, text: levelLine(r.experienceRequired ? "Experienced" : null) + htmlToText(textOf(r.keyRoleRequirements)) }]),
  );
}

export const PROVIDERS = {
  greenhouse: {
    label: "Greenhouse",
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
          application_deadline?: string | null;
          pay_input_ranges?: { min_cents: number; max_cents: number; currency_type: string }[];
        }[];
      }>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true&pay_transparency=true`);
      return listOf(data.jobs).map((j) => ({
        externalId: String(j.id),
        title: j.title,
        company,
        url: j.absolute_url,
        location: j.location?.name ?? "",
        description: htmlToText(j.content ?? ""),
        salary: rupees(j.pay_input_ranges?.map((p) => ({ min: p.min_cents / 100, max: p.max_cents / 100, currency: p.currency_type }))),
        postedAt: iso(j.first_published ?? j.updated_at),
        deadline: dayOf(j.application_deadline),
      }));
    },
  },
  lever: {
    label: "Lever",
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
          description?: string;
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
          // Some postings come with the plain text empty and the text only as HTML.
          j.descriptionPlain?.trim() || htmlToText(j.description ?? ""),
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
      const own = token === "cynlr" ? await cynlrRoles() : null;
      return listOf(data.jobs).filter((j) => own?.get(j.id)?.open !== false).map((j) => ({
        externalId: j.id,
        title: j.title,
        company,
        url: j.jobUrl,
        location: [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)].filter(Boolean).join("; "),
        description: own?.get(j.id)?.text || (j.descriptionPlain ?? ""),
        commitment: j.employmentType,
        workMode: modeOf(j.workplaceType) ?? (j.isRemote ? "Remote" : undefined),
        salary: j.compensation?.compensationTierSummary ?? undefined,
        postedAt: iso(j.publishedAt),
      }));
    },
  },
  smartrecruiters: {
    label: "SmartRecruiters",
    tokenFrom: (url) =>
      ["jobs.smartrecruiters.com", "careers.smartrecruiters.com"].includes(url.hostname) ? firstSegment(url) : null,
    async fetch(token, company) {
      type Posting = {
        id: string;
        name: string;
        releasedDate?: string;
        location?: { city?: string; country?: string; remote?: boolean; hybrid?: boolean; fullLocation?: string };
        typeOfEmployment?: { label?: string };
        experienceLevel?: { id?: string; label?: string };
        customField?: { fieldLabel?: string; valueLabel?: string }[];
      };
      type Detail = {
        postingUrl?: string;
        jobAd?: { sections?: Record<string, { title?: string; text?: string } | undefined> };
      };
      const base = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings`;
      const postings: Posting[] = [];
      for (let total = 1; postings.length < total;) {
        const page = await getJson<{ totalFound: number; content: Posting[] }>(
          `${base}?country=in&limit=100&offset=${postings.length}`,
        );
        const content = listOf(page.content);
        if (content.length === 0 && postings.length < page.totalFound) throw new Error("List ended early");
        postings.push(...content);
        total = page.totalFound;
      }
      return mapLimit(postings, 5, async (j) => {
        const level = j.experienceLevel?.id;
        const extra = (label: RegExp) => j.customField?.find((f) => label.test(f.fieldLabel ?? ""))?.valueLabel;
        const years = extra(/^total experience/i);
        const pay = extra(/salary range/i);
        const raw: RawJob = {
          externalId: j.id,
          title: j.name,
          company,
          url: `https://jobs.smartrecruiters.com/${token}/${j.id}`,
          location: `${j.location?.city ?? ""}, India`,
          description: "",
          commitment: level === "internship" ? "Internship" : j.typeOfEmployment?.label,
          workMode: j.location?.remote ? "Remote" : j.location?.hybrid ? "Hybrid" : undefined,
          entryLevel: level === "internship" || level === "entry_level",
          salary: pay && /\d{2}/.test(pay) ? pay : undefined,
          postedAt: iso(j.releasedDate),
        };
        // The description needs one more request, so ask only for likely fits.
        if (!extract(raw)) return raw;
        const detail = await getJson<Detail>(`${base}/${encodeURIComponent(j.id)}`);
        const sections = detail.jobAd?.sections ?? {};
        const text = ["jobDescription", "qualifications", "additionalInformation", "companyDescription"]
          .map((key) => sections[key])
          .filter((s) => s?.text)
          .map((s) => `${s!.title ?? ""}\n${htmlToText(s!.text!)}`);
        raw.description = levelLine(j.experienceLevel?.label) + experienceLine(years) + text.join("\n\n");
        raw.url = detail.postingUrl ?? raw.url;
        return raw;
      });
    },
  },
  workable: {
    label: "Workable",
    tokenFrom: (url) => (url.hostname === "apply.workable.com" ? firstSegment(url) : null),
    async fetch(token, company) {
      const data = await getJson<{
        jobs: {
          title: string;
          shortcode: string;
          url: string;
          employment_type?: string;
          telecommuting?: boolean;
          city?: string;
          country?: string;
          locations?: { city?: string; country?: string }[];
          published_on?: string;
          created_at?: string;
          description?: string;
          experience?: string;
        }[];
      }>(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(token)}?details=true`);
      return listOf(data.jobs).map((j) => ({
        externalId: j.shortcode,
        title: j.title,
        company,
        url: j.url,
        location: (j.locations?.length ? j.locations : [j])
          .map((place) => [place.city, place.country].filter(Boolean).join(", "))
          .join("; "),
        description: levelLine(j.experience) + htmlToText(j.description ?? ""),
        commitment: j.employment_type,
        workMode: j.telecommuting ? "Remote" : undefined,
        entryLevel: /entry level|internship/i.test(j.experience ?? ""),
        postedAt: iso(j.published_on ?? j.created_at),
      }));
    },
  },
  keka: {
    label: "Keka",
    tokenFrom: (url) => /^(?!www\.|help\.)([a-z0-9-]+)\.keka\.com$/.exec(url.hostname)?.[1] ?? null,
    async fetch(token, company) {
      const site = `https://${token}.keka.com/careers`;
      const data = await getJson<
        {
          id: number;
          title: string;
          description?: string;
          experience?: string | null;
          jobLocations?: { name?: string; city?: string; countryName?: string }[];
          salaryRange?: { minimum?: number; maximum?: number; currency?: string; salaryPeriod?: number };
          publishedOn?: string;
        }[]
      >(`${site}/api/jobs/default/active`);
      return listOf(data).map((j) => ({
        externalId: String(j.id),
        title: j.title,
        company,
        url: `${site}/jobdetails/${j.id}`,
        location: (j.jobLocations ?? [])
          .map((l) => [l.name || l.city, l.countryName].filter(Boolean).join(", "))
          .join("; "),
        description: experienceLine(j.experience) + htmlToText(j.description ?? ""),
        entryLevel: isEntry(j.experience),
        salary: rupees(
          [{ min: j.salaryRange?.minimum, max: j.salaryRange?.maximum, currency: j.salaryRange?.currency }],
          { 3: " a month", 4: " a year" }[j.salaryRange?.salaryPeriod ?? 0],
        ),
        postedAt: iso(j.publishedOn),
      }));
    },
  },
  zohorecruit: {
    label: "Zoho Recruit",
    // The whole host is the board name, because companies sit on different Zoho domains.
    tokenFrom: (url) => (/^(?!www\.)[a-z0-9-]+\.zohorecruit\.(?:in|com)$/.test(url.hostname) ? url.hostname : null),
    async fetch(token, company) {
      type Posting = {
        id: string;
        Posting_Title?: string;
        Job_Opening_Name?: string;
        City?: string | null;
        State?: string | null;
        Country?: string | null;
        Remote_Job?: boolean;
        Job_Type?: string | null;
        Work_Experience?: string | null;
        Date_Opened?: string | null;
        Job_Description?: string | null;
        Publish?: boolean;
      };
      const site = `https://${token}/jobs/Careers`;
      // The page carries its job list as JSON in a hidden field.
      const field = (await getPage(site)).match(/<input type="hidden" value="([^"]*)" id="jobs">/);
      if (!field) throw new Error("No job list on the page");
      // Companies can keep a filled job on the page. It has Publish set to false.
      const postings = listOf(JSON.parse(unescapeHtml(field[1])) as Posting[]).filter((j) => j.Publish !== false);
      const read = (j: Posting): RawJob => ({
        externalId: j.id,
        title: j.Posting_Title ?? j.Job_Opening_Name ?? "",
        company,
        url: `${site}/${j.id}`,
        location: [j.City, j.State, j.Country].filter(Boolean).join(", "),
        description: experienceLine(j.Work_Experience) + htmlToText(j.Job_Description ?? ""),
        commitment: j.Job_Type ?? undefined,
        workMode: j.Remote_Job ? "Remote" : undefined,
        entryLevel: isEntry(j.Work_Experience),
        postedAt: iso(j.Date_Opened),
      });
      return mapLimit(postings, 2, async (j) => {
        // Some companies leave these out of the list or cut the text short, so open the job itself.
        if (j.Job_Description && !j.Job_Description.endsWith("...") && j.Date_Opened) return read(j);
        if (!extract(read(j))) return read(j);
        const script = (await getPage(`${site}/${j.id}`)).match(/var jobs = JSON\.parse\('(.*?)'\);/);
        if (!script) throw new Error(`No details for job ${j.id}`);
        const [detail] = listOf(JSON.parse(unescapeJs(script[1])) as Posting[]);
        return read({ ...j, ...detail });
      });
    },
  },
  himalayas: {
    label: "Himalayas",
    credit: "Himalayas",
    // Every run walks the whole search, so a job that is gone for 3 days has closed.
    keepDays: 3,
    async fetch() {
      type Item = {
        guid: string;
        title: string;
        companyName: string;
        applicationLink: string;
        employmentType?: string;
        minSalary?: number | null;
        maxSalary?: number | null;
        currency?: string | null;
        salaryPeriod?: string | null;
        seniority?: string[];
        locationRestrictions?: string[];
        description?: string;
        pubDate?: number;
        expiryDate?: number;
      };
      const searches = ["seniority=Entry-level", "employment_type=Intern", "seniority=Mid-level&q=software+developer"];
      const found = new Map<string, RawJob>();
      const readSearch = async (search: string) => {
        // Pages can be short, so only an empty page ends the list.
        for (let page = 1; page <= 60; page++) {
          const data = await getJson<{ jobs: Item[] }>(
            `https://himalayas.app/jobs/api/search?country=IN&ai_training=hide&sort=recent&${search}&page=${page}`,
          );
          const items = listOf(data.jobs);
          if (items.length === 0) return;
          for (const j of items) add(j);
          await sleep(500);
        }
      };
      const add = (j: Item) => {
        const places = j.locationRestrictions ?? [];
        const job: RawJob = {
          externalId: j.guid,
          title: j.title,
          company: j.companyName,
          url: j.applicationLink,
          location: places.length
            ? places.includes("India")
              ? "Remote, India"
              : places.join("; ")
            : "Remote, Worldwide",
          description: htmlToText(j.description ?? ""),
          commitment: j.employmentType,
          workMode: "Remote",
          salary: j.minSalary
            ? `${j.currency ?? ""} ${j.minSalary.toLocaleString("en-IN")} to ${(j.maxSalary ?? j.minSalary).toLocaleString("en-IN")} ${j.salaryPeriod ?? ""}`.trim()
            : undefined,
          entryLevel: j.seniority?.includes("Entry-level"),
          postedAt: iso((j.pubDate ?? 0) * 1000),
          deadline: dayOf((j.expiryDate ?? 0) * 1000),
        };
        // A mid-level job counts only when its text states a low requirement. One that does not fit is passed on, so it closes.
        const facts = extract(job);
        if (!facts || facts.entryLabel || facts.openToFreshers || facts.minYears !== null) found.set(j.guid, job);
      };
      await Promise.all(searches.map(readSearch));
      return [...found.values()];
    },
  },
  jobicy: {
    label: "Jobicy",
    credit: "Jobicy",
    keepDays: 7,
    async fetch(region) {
      const data = await getJson<{
        jobs: {
          id: number;
          url: string;
          jobTitle: string;
          companyName: string;
          jobType?: string[];
          jobGeo?: string;
          jobLevel?: string;
          jobDescription?: string;
          pubDate?: string;
          expiryDate?: string;
        }[];
      }>(`https://jobicy.com/api/v2/remote-jobs?count=50&geo=${encodeURIComponent(region)}`);
      return listOf(data.jobs).map((j) => ({
        externalId: String(j.id),
        title: htmlToText(j.jobTitle),
        company: htmlToText(j.companyName),
        url: j.url,
        location: `Remote, ${j.jobGeo ?? ""}`,
        description: htmlToText(j.jobDescription ?? ""),
        commitment: j.jobType?.join(", "),
        workMode: "Remote",
        postedAt: iso(j.pubDate),
        deadline: dayOf(j.expiryDate),
      }));
    },
  },
  remoteok: {
    label: "Remote OK",
    credit: "Remote OK",
    keepDays: 7,
    async fetch() {
      const data =
        await getJson<
          {
            id?: string;
            position?: string;
            company?: string;
            location?: string;
            description?: string;
            url?: string;
            date?: string;
          }[]
        >("https://remoteok.com/api");
      // The first entry is the terms notice. A blank location means anywhere.
      return listOf(data)
        .filter((j) => j.id && j.position && j.url)
        .map((j) => ({
          externalId: j.id!,
          title: htmlToText(j.position!),
          company: htmlToText(j.company ?? ""),
          url: j.url!,
          location: `Remote, ${j.location || "Worldwide"}`,
          description: htmlToText(j.description ?? ""),
          workMode: "Remote",
          postedAt: iso(j.date),
        }));
    },
  },
} satisfies Record<string, Provider>;

export type ProviderName = keyof typeof PROVIDERS;
/** The same list, seen through the shared type so optional fields can be read. */
const ALL: Record<ProviderName, Provider> = PROVIDERS;
export const keepDays = (name: ProviderName) => ALL[name].keepDays;
export const creditFor = (name: string) => (isProvider(name) ? (ALL[name].credit ?? null) : null);
export const isProvider = (name: string): name is ProviderName => Object.hasOwn(PROVIDERS, name);

/** Turns a careers page link into a provider and board name. */
export function boardFromUrl(link: string): { provider: ProviderName; token: string } | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  for (const [provider, p] of Object.entries(ALL)) {
    const token = p.tokenFrom?.(url);
    if (token) return { provider: provider as ProviderName, token };
  }
  return null;
}
