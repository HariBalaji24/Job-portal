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
import { boardFromUrl, PROVIDERS } from "./providers.ts";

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
  assert.deepEqual(boardFromUrl("https://tvsnext.keka.com/careers/jobdetails/1"), { provider: "keka", token: "tvsnext" });
  assert.deepEqual(boardFromUrl("https://raptee.zohorecruit.in/jobs/Careers"), { provider: "zohorecruit", token: "raptee.zohorecruit.in" });
  assert.equal(boardFromUrl("https://www.keka.com/careers"), null);
  assert.equal(boardFromUrl("https://raptee.zohorecruit.in.evil.com/jobs"), null);
  assert.equal(boardFromUrl("https://evil-greenhouse.io/x"), null);
  assert.equal(boardFromUrl("not a link"), null);
});

/** Answers requests from a map of link to body, and fails on any other link. */
async function withPages<T>(pages: Record<string, string>, task: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(pages[String(url)] ?? "", { status: String(url) in pages ? 200 : 404 });
  try {
    return await task();
  } finally {
    globalThis.fetch = real;
  }
}

test("reads the last day from Greenhouse and Jobicy, by the date in India", async () => {
  const pages = {
    "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true": JSON.stringify({
      jobs: [
        { id: 1, title: "Developer", absolute_url: "https://a.in/1", application_deadline: "2027-01-05T15:45:00-05:00" },
        { id: 2, title: "Tester", absolute_url: "https://a.in/2", application_deadline: null },
      ],
    }),
    "https://jobicy.com/api/v2/remote-jobs?count=50&geo=india": JSON.stringify({
      jobs: [{ id: 3, url: "https://a.in/3", jobTitle: "Developer", companyName: "Acme", expiryDate: "2027-01-19T10:00:00+00:00" }],
    }),
  };
  const jobs = await withPages(pages, async () => [...(await PROVIDERS.greenhouse.fetch("acme", "Acme")), ...(await PROVIDERS.jobicy.fetch("india"))]);
  assert.deepEqual(jobs.map((j) => j.deadline), ["2027-01-06", null, "2027-01-19"]);
});

test("reads Keka jobs with their experience field", async () => {
  const place = { name: "Chennai", countryName: "India" };
  const pages = {
    "https://acme.keka.com/careers/api/jobs/default/active": JSON.stringify([
      { id: 7, title: "Data Intern", description: "<p>Python</p>", experience: "0 - 1", jobLocations: [place], publishedOn: "2026-12-17T10:01:32Z" },
      { id: 8, title: "Developer", description: "", experience: "5 to 7 Yrs", jobLocations: [place, { name: "Madurai", countryName: "India" }] },
    ]),
  };
  const [a, b] = await withPages(pages, () => PROVIDERS.keka.fetch("acme", "Acme"));
  assert.equal(a.url, "https://acme.keka.com/careers/jobdetails/7");
  assert.equal(a.description, "Experience: 0 - 1 years\n\nPython");
  assert.deepEqual([a.entryLevel, a.location, a.postedAt], [true, "Chennai, India", "2026-12-17T10:01:32.000Z"]);
  assert.deepEqual([b.entryLevel, b.location], [false, "Chennai, India; Madurai, India"]);
  assert.match(b.description, /^Experience: 5 to 7 Yrs$/m);
});

test("reads Zoho Recruit jobs, skips filled ones and opens a job when the list is thin", async () => {
  const site = "https://acme.zohorecruit.in/jobs/Careers";
  const base = { City: "Chennai", Country: "India", Publish: true };
  const list = [
    { ...base, id: "1", Posting_Title: "Web Developer", Job_Description: "<b>R&amp;D</b> team's \"React\"", Date_Opened: "2026-12-01", Work_Experience: "0-1 year" },
    { ...base, id: "2", Posting_Title: "QA Trainee" },
    { ...base, id: "3", Posting_Title: "Backend Developer", Publish: false },
    { ...base, id: "4", Posting_Title: "Sales Executive" },
  ];
  const encoded = JSON.stringify(list).replaceAll("&", "&amp;").replaceAll('"', "&#34;").replaceAll("'", "&#39;").replaceAll("<", "&lt;");
  const detail = JSON.stringify([{ ...list[1], Job_Description: "<p>Selenium \"suite\"</p>", Date_Opened: "2026-11-20", Work_Experience: "Fresher" }]);
  const escaped = detail.replaceAll("\\", "\\\\").replaceAll('"', "\\x22").replaceAll("/", "\\/").replaceAll("-", "\\-");
  const pages = {
    [site]: `<html><input type="hidden" value="${encoded}" id="jobs"></html>`,
    [`${site}/2`]: `<script>var jobs = JSON.parse('${escaped}');\nvar page_id  = '9';</script>`,
  };
  const jobs = await withPages(pages, () => PROVIDERS.zohorecruit.fetch("acme.zohorecruit.in", "Acme"));
  assert.deepEqual(jobs.map((j) => j.externalId), ["1", "2", "4"]);
  assert.equal(jobs[0].description, `Experience: 0-1 year\n\nR&D team's "React"`);
  assert.equal(jobs[1].description, `Experience: Fresher\n\nSelenium "suite"`);
  assert.deepEqual([jobs[1].postedAt, jobs[1].entryLevel, jobs[1].url], ["2026-11-20T00:00:00.000Z", true, `${site}/2`]);
  await assert.rejects(withPages({ [site]: "<html>Moved</html>" }, () => PROVIDERS.zohorecruit.fetch("acme.zohorecruit.in", "Acme")), /No job list/);
});

test("a job that is still listed but no longer fits closes at once, unless it is tracked", async () => {
  for (const keepDays of [undefined, 3]) {
    const { db, run, open } = await setup();
    await run([job("a"), job("b"), job("c")], keepDays);
    const [b] = await db.select().from(schema.jobs).where(eq(schema.jobs.externalId, "b"));
    await db.insert(schema.applications).values({ jobId: b.id, status: "Applied" });
    const senior = [job("a", "Senior Software Engineer"), job("b", "Senior Software Engineer"), job("c")];
    assert.equal((await run(senior, keepDays)).expired, 1);
    await run(senior, keepDays);
    assert.deepEqual(await open(), ["b", "c"]);
  }
});
