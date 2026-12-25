import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import { jobs, profile } from "../db/schema.ts";

// Compares texts by meaning, so "built REST services" is close to "backend
// development" with no word in common. It uses potion-base-8M, a small open
// model that is only a table of word vectors, so nothing leaves the app. See
// model/README.md.

const SIZE = 256;

let model: { ids: Map<string, number>; table: Int8Array } | undefined;
function load() {
  const read = (file: string) => readFileSync(join(process.cwd(), "model", file));
  return (model ??= {
    ids: new Map(read("words.txt").toString().split("\n").map((word, id) => [word, id])),
    table: new Int8Array(read("vectors.bin")),
  });
}

/** Splits a word into the longest pieces the model knows, as BERT does. */
function pieces(word: string, ids: Map<string, number>): number[] {
  const found: number[] = [];
  for (let start = 0; start < word.length;) {
    let end = word.length;
    let id: number | undefined;
    for (; end > start && id === undefined; end--) id = ids.get((start ? "##" : "") + word.slice(start, end));
    if (id === undefined) return [];
    found.push(id);
    start = end + 1;
  }
  return found;
}

/** The meaning of a text as a list of numbers with length 1. */
export function vectorOf(text: string): number[] {
  const { ids, table } = load();
  const sum = new Array<number>(SIZE).fill(0);
  const plain = text.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  for (const [word] of plain.matchAll(/[\p{P}\p{Script=Han}$+<=>^`|~]|[^\s\p{P}\p{Script=Han}$+<=>^`|~]+/gu)) {
    for (const id of pieces(word, ids)) for (let i = 0; i < SIZE; i++) sum[i] += table[id * SIZE + i];
  }
  const length = Math.hypot(...sum) || 1;
  return sum.map((n) => n / length);
}

type Text = { title: string; description: string };

/** Returns a function that rates a job against your resume. Without a resume every job is null. */
export async function rater(db: Pick<Db, "select">): Promise<(job: Text) => number | null> {
  const [me] = await db.select({ resume: sql<string | null>`${profile.data}->>'resume'` }).from(profile).where(eq(profile.id, 1));
  if (!me?.resume?.trim()) return () => null;
  const mine = vectorOf(me.resume);
  return (job) => vectorOf(`${job.title}. ${job.description}`).reduce((total, n, i) => total + n * mine[i], 0);
}

/** Rates every open job again. Needed only after the resume changes. */
export async function rateOpenJobs(db: Db) {
  const rate = await rater(db);
  const open = await db.select({ id: jobs.id, title: jobs.title, description: jobs.description }).from(jobs).where(isNull(jobs.expiredAt));
  const rated = JSON.stringify(open.map((job) => ({ id: job.id, closeness: rate(job) })));
  await db.execute(sql`update jobs set closeness = r.closeness from json_to_recordset(${rated}::json) as r(id int, closeness real) where jobs.id = r.id`);
}
