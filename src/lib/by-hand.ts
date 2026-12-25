import { eq } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import { applications, jobs, sources, statusHistory } from "../db/schema.ts";
import { rater } from "./closeness.ts";
import { readFacts } from "./extract.ts";

/** The source of jobs you add yourself. The collector never reads or closes it. */
export const BY_HAND = "manual";

export type HandJob = { title: string; company: string; link: string; location: string; description: string; deadline: string };
export const HAND_FIELDS = ["title", "company", "link", "location", "description", "deadline"] as const;

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** What is wrong with a job, or null. */
export function problemWith(job: HandJob): string | null {
  if (!job.title) return "no title";
  if (!job.company) return "no company";
  if (!/^https?:\/\/\S+\.\S+/i.test(job.link)) return "the link must start with https://";
  if (job.deadline && !isDay(job.deadline)) return "the last date must look like 2027-01-31";
  return null;
}

/** Adds the job and saves it. A link the app already has is only saved. Returns the job's id. */
export async function addByHand(db: Db, job: HandJob): Promise<{ id: number; isNew: boolean }> {
  return db.transaction(async (tx) => {
    let [found] = await tx.select({ id: jobs.id }).from(jobs).where(eq(jobs.url, job.link)).limit(1);
    const isNew = !found;
    if (!found) {
      await tx.insert(sources).values({ provider: BY_HAND, token: BY_HAND, company: "Added by you", enabled: false }).onConflictDoNothing();
      const [source] = await tx.select().from(sources).where(eq(sources.provider, BY_HAND));
      const text = { title: job.title.slice(0, 200), location: job.location.slice(0, 200), description: job.description.slice(0, 20_000) };
      const facts = readFacts({ ...text, externalId: job.link, company: job.company, url: job.link, postedAt: null });
      [found] = await tx
        .insert(jobs)
        .values({
          ...text,
          ...facts,
          deadline: job.deadline || facts.deadline,
          closeness: (await rater(tx))(text),
          sourceId: source.id,
          externalId: job.link,
          companyName: job.company.slice(0, 100),
          url: job.link,
        })
        .returning({ id: jobs.id });
    }
    const saved = await tx.insert(applications).values({ jobId: found.id, status: "Saved" }).onConflictDoNothing().returning();
    if (saved.length) await tx.insert(statusHistory).values({ jobId: found.id, status: "Saved" });
    return { id: found.id, isNew };
  });
}

/** Reads CSV text into rows of cells. Handles quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n") endRow();
    else if (c !== "\r" && c !== "\uFEFF") cell += c;
  }
  endRow();
  return rows;
}

/** Turns a CSV with a heading row into jobs. */
export function jobsFromCsv(text: string): HandJob[] | string {
  const [head = [], ...rows] = parseCsv(text);
  const columns = head.map((h) => h.toLowerCase());
  const lacking = ["title", "company", "link"].filter((name) => !columns.includes(name));
  if (lacking.length) return `The first row must name the columns. Missing: ${lacking.join(", ")}.`;
  return rows.map((row) => Object.fromEntries(HAND_FIELDS.map((name) => [name, row[columns.indexOf(name)] ?? ""])) as HandJob);
}
