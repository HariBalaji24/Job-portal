import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { getDb, type Db } from "../db/index.ts";
import * as schema from "../db/schema.ts";
import type { RawJob } from "../lib/types.ts";
import { collectAll, collectSource } from "./collect.ts";
import { COMPANIES } from "./companies.ts";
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
  /** Makes everything on record this many hours older. */
  const pass = async (hours: number) => {
    const by = sql`make_interval(hours => ${hours}::int)`;
    await db.update(schema.jobs).set({ lastVerifiedAt: sql`${schema.jobs.lastVerifiedAt} - ${by}` });
    await db.update(schema.fetchRuns).set({ startedAt: sql`${schema.fetchRuns.startedAt} - ${by}` });
  };
  return { db, source, run, open, pass };
}

test("adds, updates and closes jobs", async () => {
  const { db, run, open, pass } = await setup();
  const first = await run([job("a"), job("b"), job("c", "Sales Executive")]);
  assert.deepEqual([first.received, first.kept, first.added], [3, 2, 2]);

  const again = await run([job("a", "Backend Intern"), job("b")]);
  assert.deepEqual([again.added, again.expired], [0, 0]);
  const [a] = await db.select().from(schema.jobs).where(eq(schema.jobs.externalId, "a"));
  assert.equal(a.title, "Backend Intern");
  assert.deepEqual(a.roles, ["Backend"]);

  await pass(3);
  await run([job("a")]);
  assert.deepEqual(await open(), ["a", "b"], "one miss is not enough");
  await run([job("a")]);
  assert.deepEqual(await open(), ["a", "b"], "nor are two within minutes");
  await pass(3);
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

test("an answer that is suddenly empty or half as long closes nothing for two days", async () => {
  for (const short of [[], ["1", "2", "3"]]) {
    const { run, open, pass } = await setup();
    const many = Array.from({ length: 12 }, (_, i) => job(String(i + 1)));
    await run(many);
    for (let i = 0; i < 4; i++) {
      await pass(3);
      const result = await run(short.map((id) => job(id)));
      assert.deepEqual([result.ok, result.expired], [true, 0]);
      assert.match(result.error!, /fewer openings than usual/);
    }
    assert.equal((await open()).length, 12);
    // Two days on, the short list is the real one.
    for (const hours of [30, 12, 3]) {
      await pass(hours);
      await run(short.map((id) => job(id)));
    }
    assert.deepEqual(await open(), short);
  }
});

test("a lost database stops one board's turn, not the app, and closes nothing", async () => {
  const { db, source, run, open } = await setup();
  await run([job("a"), job("b")]);
  const down = new Proxy(db, { get: () => () => { throw new Error("connection refused"); } }) as Db;
  const result = await collectSource(down, source, async () => ({ jobs: [job("a")] }));
  assert.deepEqual([result.ok, result.error], [false, "connection refused"]);
  assert.deepEqual(await open(), ["a", "b"]);
  assert.equal((await run([job("a"), job("b"), job("c")])).added, 1, "the next run carries on");
});

test("two collections at the same time read each board once", async () => {
  const { db } = await setup();
  // Every board answers "not found", which is quick and must not stop the others.
  const lists = await withPages({}, () => Promise.all([collectAll(db), collectAll(db)]));
  const all = lists.flat();
  assert.equal(all.length, COMPANIES.length + 1);
  assert.equal(new Set(all.map((r) => r.source)).size, new Set([...COMPANIES.map((c) => c[2]), "Acme"]).size);
  assert.ok(all.every((r) => !r.ok));
  assert.equal((await withPages({}, () => collectAll(db))).length, 0, "nor are they read again minutes later");
  await db.update(schema.sources).set({ lastStartedAt: sql`now() - interval '20 minutes'` });
  assert.equal((await withPages({}, () => collectAll(db))).length, all.length, "the retry after 20 minutes reads them all");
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
    "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true&pay_transparency=true": JSON.stringify({
      jobs: [
        { id: 1, title: "Developer", absolute_url: "https://a.in/1", application_deadline: "2027-01-05T15:45:00-05:00", pay_input_ranges: [{ min_cents: 2000000, max_cents: 2500000, currency_type: "INR" }] },
        { id: 2, title: "Tester", absolute_url: "https://a.in/2", application_deadline: null, pay_input_ranges: [{ min_cents: 11520000, max_cents: 19440000, currency_type: "USD" }] },
      ],
    }),
    "https://jobicy.com/api/v2/remote-jobs?count=50&geo=india": JSON.stringify({
      jobs: [{ id: 3, url: "https://a.in/3", jobTitle: "Developer", companyName: "Acme", expiryDate: "2027-01-19T10:00:00+00:00" }],
    }),
  };
  const jobs = await withPages(pages, async () => [...(await PROVIDERS.greenhouse.fetch("acme", "Acme")), ...(await PROVIDERS.jobicy.fetch("india"))]);
  assert.deepEqual(jobs.map((j) => j.deadline), ["2027-01-06", null, "2027-01-19"]);
  assert.deepEqual(jobs.map((j) => ("salary" in j ? j.salary : undefined)), ["INR 20,000 to 25,000", undefined, undefined], "a range in dollars is for another country");
});

test("reads Keka jobs with their experience field", async () => {
  const place = { name: "Chennai", countryName: "India" };
  const pages = {
    "https://acme.keka.com/careers/api/jobs/default/active": JSON.stringify([
      { id: 7, title: "Data Intern", description: "<p>Python</p>", experience: "0 - 1", jobLocations: [place], publishedOn: "2026-12-17T10:01:32Z" },
      { id: 8, title: "Developer", description: "", experience: "5 to 7 Yrs", jobLocations: [place, { name: "Madurai", countryName: "India" }], salaryRange: { minimum: 325000, maximum: 400000, currency: "INR", salaryPeriod: 4 } },
      { id: 9, title: "Tester", description: "", salaryRange: { minimum: 12, maximum: 18, currency: "INR", salaryPeriod: 4 } },
    ]),
  };
  const [a, b, c] = await withPages(pages, () => PROVIDERS.keka.fetch("acme", "Acme"));
  assert.deepEqual([a.salary, b.salary, c.salary], [undefined, "INR 3,25,000 to 4,00,000 a year", undefined], "12 rupees a year is a mistake");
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

test("reads CynLr's roles from its own site and leaves out the closed ones", async () => {
  const role = (id: string, over: object) => `{"role":${JSON.stringify({ _id: id, ashbyJobPostingId: id, active: true, experienceRequired: false, ...over })},"location":"$5:x","slug":"in/${id}"}`;
  const text = "<p>C++ – and</p><p>CUDA</p>";
  const rows = `5:[${[role("a", { keyRoleRequirements: "$1c" }), role("b", { active: false }), role("c", { experienceRequired: true, keyRoleRequirements: "<p>VHDL</p>" })].join()}]\n1c:T${Buffer.byteLength(text).toString(16)},${text}1d:"more"`;
  const pages = {
    "https://api.ashbyhq.com/posting-api/job-board/cynlr?includeCompensation=true": JSON.stringify({
      jobs: ["a", "b", "c", "d"].map((id) => ({ id, title: "Engineer", jobUrl: `https://a.in/${id}`, descriptionPlain: "See our site" })),
    }),
    // The data arrives in pieces that can break anywhere.
    "https://www.cynlr.com/careers": [rows.slice(0, 60), rows.slice(60)].map((part) => `<script>self.__next_f.push([1,${JSON.stringify(part)}])</script>`).join(""),
  };
  const jobs = await withPages(pages, () => PROVIDERS.ashby.fetch("cynlr", "CynLr"));
  assert.deepEqual(jobs.map((j) => [j.externalId, j.description]), [["a", "C++ – and\nCUDA"], ["c", "Job level: Experienced.\n\nVHDL"], ["d", "See our site"]]);
  await assert.rejects(withPages({ ...pages, "https://www.cynlr.com/careers": "<html>Moved</html>" }, () => PROVIDERS.ashby.fetch("cynlr", "CynLr")), /No role list/);
});

test("a collection never touches the answer you gave", async () => {
  const { db, run } = await setup();
  await run([job("a")]);
  await db.update(schema.jobs).set({ myAnswer: "yes" });
  await run([job("a", "Software Engineer Intern, Chennai")]);
  const [row] = await db.select().from(schema.jobs);
  assert.deepEqual([row.title, row.myAnswer], ["Software Engineer Intern, Chennai", "yes"]);
});

test("reads a Lever job whose text comes only as HTML", async () => {
  const pages = {
    "https://api.lever.co/v0/postings/acme?mode=json": JSON.stringify([
      { id: "1", text: "Developer", hostedUrl: "https://a.in/1", createdAt: 1, descriptionPlain: "", description: "<div>Experience: 0-1 years</div>" },
    ]),
  };
  const [only] = await withPages(pages, () => PROVIDERS.lever.fetch("acme", "Acme"));
  assert.equal(only.description, "Experience: 0-1 years");
});

test("two queries never share a connection, because that hangs Supabase's pooler", () => {
  process.env.DATABASE_URL = "postgres://nobody@localhost/none";
  const { options } = (getDb() as unknown as { $client: { options: { max_pipeline: number; query_timeout: number } } }).$client;
  assert.equal(options.max_pipeline, 1);
  assert.ok(options.query_timeout > 0 && options.query_timeout <= 60, "a silent pooler ends in an error, not in a stall");
});
