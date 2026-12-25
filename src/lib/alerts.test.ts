import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "../db/index.ts";
import * as schema from "../db/schema.ts";
import { agenda } from "./agenda.ts";
import { addDevice, sendAlerts, type Alert } from "./alerts.ts";
import { addByHand, BY_HAND, jobsFromCsv, parseCsv, problemWith, type HandJob } from "./by-hand.ts";
import { openJobs, trackedJobs } from "./open-jobs.ts";
import { EMPTY_PROFILE } from "./types.ts";

async function setup() {
  const pg = drizzle({ client: new PGlite(), schema });
  await migrate(pg, { migrationsFolder: "drizzle" });
  return pg as unknown as Db;
}

const hand = (over: Partial<HandJob> = {}): HandJob => ({
  title: "Junior React Developer", company: "Acme", link: "https://acme.in/jobs/1", location: "Chennai", description: "React, Node.js. 0-1 years of experience", deadline: "", ...over,
});
/** 10 in the morning in India, a number of days from 1 March 2027. */
const morning = (n = 0) => new Date(Date.parse("2027-03-01T04:30:00Z") + n * 864e5);

test("sends each new match once, and never at night", async () => {
  const db = await setup();
  const sent: { to: string; alert: Alert }[] = [];
  const send = async ({ endpoint }: { endpoint: string }, alert: Alert) => void sent.push({ to: endpoint, alert });
  await db.insert(schema.profile).values({ id: 1, data: { ...EMPTY_PROFILE, skills: ["React", "Node.js"], roles: ["Frontend"], cities: ["Chennai"], alertScore: 60 } });
  const [source] = await db.insert(schema.sources).values({ provider: "lever", token: "acme", company: "Acme" }).returning();
  const add = async (link: string, over: Partial<HandJob>, firstSeenAt: Date) => {
    const { id } = await addByHand(db, hand({ link, ...over }));
    await db.delete(schema.applications).where(eq(schema.applications.jobId, id));
    await db.update(schema.jobs).set({ sourceId: source.id, firstSeenAt }).where(eq(schema.jobs.id, id));
    return id;
  };

  await add("https://a.in/old", { title: "Old React Developer" }, morning(-5));
  assert.deepEqual(await sendAlerts(db, morning(), send), [], "no device, nothing sent");
  await addDevice(db, { endpoint: "https://push/1", p256dh: "k", auth: "a" });
  // Postgres keeps microseconds, which a JavaScript date drops.
  await db.update(schema.alerts).set({ jobsSentAt: sql`'2027-02-28T04:30:00.123456Z'::timestamptz` });

  const id = await add("https://a.in/new", {}, morning());
  await add("https://a.in/weak", { title: "PHP Developer", description: "PHP. 3 years of experience", location: "Kolkata" }, morning());
  assert.deepEqual(await sendAlerts(db, new Date("2027-02-28T20:00:00Z"), send), [], "1:30 at night");
  const [alert] = await sendAlerts(db, morning(), send);
  assert.equal(alert.title, "New job: Junior React Developer");
  assert.equal(alert.url, `/jobs/${id}`);
  assert.deepEqual(await sendAlerts(db, morning(), send), [], "not twice");

  await add("https://a.in/3", { title: "Web Developer" }, morning(1));
  await add("https://a.in/4", { title: "Frontend Developer" }, morning(1));
  assert.equal((await sendAlerts(db, morning(1), send))[0].title, "2 new jobs fit you");
  assert.deepEqual(sent.map((s) => s.to), ["https://push/1", "https://push/1"]);
});

test("sends close dates once a day and forgets a device that is gone", async () => {
  const db = await setup();
  await addDevice(db, { endpoint: "https://push/gone", p256dh: "k", auth: "a" });
  await addDevice(db, { endpoint: "https://push/down", p256dh: "k", auth: "a" });
  await db.insert(schema.events).values([{ day: "2027-03-02", title: "Hiring test" }, { day: "2027-03-09", title: "Too far" }]);
  await addByHand(db, hand({ deadline: "2027-03-04" }));
  const send = async ({ endpoint }: { endpoint: string }) => {
    throw Object.assign(new Error("no"), { statusCode: endpoint.endsWith("gone") ? 410 : 500 });
  };
  const quiet = console.error;
  console.error = () => {};
  try {
    const [alert] = await sendAlerts(db, morning(), send);
    assert.equal(alert.title, "2 dates coming up");
    assert.equal(alert.body, "Tomorrow: Hiring test\nIn 3 days: Applications close: Junior React Developer at Acme");
    assert.deepEqual((await db.select().from(schema.devices)).map((d) => d.endpoint), ["https://push/down"]);
    assert.deepEqual(await sendAlerts(db, morning(), send), [], "once a day");
    assert.equal((await sendAlerts(db, morning(1), send))[0].title, "One date coming up");
  } finally {
    console.error = quiet;
  }
});

test("adds a job by hand, keeps it out of the collector and never doubles a link", async () => {
  const db = await setup();
  const first = await addByHand(db, hand({ title: "Senior Sales Lead", link: "https://x.in/1" }));
  assert.equal(first.isNew, true, "your own job is never filtered out");
  assert.deepEqual(await addByHand(db, hand({ link: "https://x.in/1" })), { id: first.id, isNew: false });
  const [source] = await db.select().from(schema.sources);
  assert.deepEqual([source.provider, source.enabled], [BY_HAND, false]);
  const [job] = await openJobs(db, EMPTY_PROFILE);
  assert.deepEqual([job.status, job.cities, job.minYears, job.skills], ["Saved", ["Chennai"], 0, ["React", "Node.js"]]);
  assert.equal((await db.select().from(schema.statusHistory)).length, 1);
  assert.match(problemWith(hand({ link: "javascript:alert(1)" }))!, /https/);
  assert.match(problemWith(hand({ deadline: "31/01/2027" }))!, /2027-01-31/);
});

test("lists next steps, last dates, follow-ups and your own dates in order", async () => {
  const db = await setup();
  const { id } = await addByHand(db, hand({ deadline: "2027-03-20" }));
  const list = async () => agenda(await trackedJobs(db), await db.select().from(schema.events)).map((i) => `${i.day} ${i.kind}`);
  await db.insert(schema.events).values({ day: "2027-03-01", title: "Walk-in" });
  assert.deepEqual(await list(), ["2027-03-01 event", "2027-03-20 deadline"]);
  await db.update(schema.applications).set({ status: "Applied", appliedOn: "2027-02-25" }).where(eq(schema.applications.jobId, id));
  assert.deepEqual(await list(), ["2027-03-01 event", "2027-03-07 follow-up"]);
  await db.update(schema.applications).set({ nextStep: "Interview", nextStepOn: "2027-02-27" }).where(eq(schema.applications.jobId, id));
  assert.deepEqual(await list(), ["2027-02-27 step", "2027-03-01 event"]);
});

test("reads CSV files", () => {
  assert.deepEqual(parseCsv('\uFEFFa,"b ""x"", c"\r\n\r\n"two\nlines",z'), [["a", 'b "x", c'], ["two\nlines", "z"]]);
  assert.deepEqual(jobsFromCsv("Company,Title,Link\nAcme,SDE,https://a.in/1"), [
    { title: "SDE", company: "Acme", link: "https://a.in/1", location: "", description: "", deadline: "" },
  ]);
  assert.match(jobsFromCsv("name,link\nx,y") as string, /Missing: title, company/);
});
