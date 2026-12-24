import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "../db/index.ts";
import * as schema from "../db/schema.ts";
import type { RawJob } from "../lib/types.ts";
import { collectSource } from "./collect.ts";
import { boardFromUrl } from "./providers.ts";

const job = (externalId: string, title = "Software Engineer Intern"): RawJob => ({
  externalId, title, company: "Acme", url: `https://example.com/${externalId}`,
  location: "Chennai, India", description: "React", postedAt: new Date().toISOString(),
});

async function setup() {
  const pg = drizzle({ client: new PGlite(), schema });
  await migrate(pg, { migrationsFolder: "drizzle" });
  const db = pg as unknown as Db;
  const [source] = await db.insert(schema.sources).values({ provider: "lever", token: "acme", company: "Acme" }).returning();
  const run = (jobs: RawJob[], keepDays?: number) => collectSource(db, source, async () => ({ jobs, keepDays }));
  const open = async () =>
    (await db.select().from(schema.jobs)).filter((j) => !j.expiredAt).map((j) => j.externalId).sort();
  return { db, source, run, open };
}

test("adds, updates and closes jobs", async () => {
  const { db, run, open } = await setup();
  const first = await run([job("a"), job("b"), job("c", "Sales Executive")]);
  assert.deepEqual([first.received, first.kept, first.added], [3, 2, 2]);

  const again = await run([job("a", "Backend Intern"), job("b")]);
  assert.deepEqual([again.added, again.expired], [0, 0]);
  const [a] = await db.select().from(schema.jobs).where(eq(schema.jobs.externalId, "a"));
  assert.equal(a.title, "Backend Intern");
  assert.deepEqual(a.roles, ["Backend"]);

  await run([job("a")]);
  assert.deepEqual(await open(), ["a", "b"], "one miss is not enough");
  assert.equal((await run([job("a")])).expired, 1);
  assert.deepEqual(await open(), ["a"]);

  await run([job("a"), job("b")]);
  assert.deepEqual(await open(), ["a", "b"], "a job that comes back reopens");
});

test("skips posts older than a year", async () => {
  const { run, open } = await setup();
  await run([job("new"), { ...job("old"), postedAt: "2018-06-28T00:00:00Z" }, { ...job("undated"), postedAt: null }]);
  assert.deepEqual(await open(), ["new", "undated"]);
});

test("a failed fetch never closes jobs, and misses must be in a row", async () => {
  const { db, source, run, open } = await setup();
  await run([job("a")]);
  for (let i = 0; i < 3; i++) {
    const r = await collectSource(db, source, async () => { throw new Error("HTTP 500"); });
    assert.equal(r.error, "HTTP 500");
  }
  assert.deepEqual(await open(), ["a"]);
  await run([]);
  await run([job("a")]);
  await run([]);
  assert.deepEqual(await open(), ["a"]);
});

test("a partial feed closes a job only after it has been gone for long enough", async () => {
  const { db, run, open } = await setup();
  await run([job("a")], 3);
  for (let i = 0; i < 3; i++) await run([], 3);
  assert.deepEqual(await open(), ["a"]);
  await db.update(schema.jobs).set({ lastVerifiedAt: new Date(Date.now() - 4 * 864e5) });
  await run([], 3);
  assert.deepEqual(await open(), []);
});

test("reads the board from a careers link", () => {
  assert.deepEqual(boardFromUrl("https://jobs.lever.co/cred/abc"), { provider: "lever", token: "cred" });
  assert.deepEqual(boardFromUrl("https://job-boards.greenhouse.io/groww"), { provider: "greenhouse", token: "groww" });
  assert.deepEqual(boardFromUrl("https://boards.greenhouse.io/embed/job_board?for=groww"), { provider: "greenhouse", token: "groww" });
  assert.deepEqual(boardFromUrl("https://jobs.smartrecruiters.com/Freshworks/7440-x"), { provider: "smartrecruiters", token: "Freshworks" });
  assert.equal(boardFromUrl("https://evil-greenhouse.io/x"), null);
  assert.equal(boardFromUrl("not a link"), null);
});
