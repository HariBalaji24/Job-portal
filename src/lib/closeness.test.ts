import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { collectSource } from "../collect/collect.ts";
import type { Db } from "../db/index.ts";
import * as schema from "../db/schema.ts";
import { rateOpenJobs, vectorOf } from "./closeness.ts";
import { EMPTY_PROFILE, type RawJob } from "./types.ts";

const like = (a: string, b: string) => {
  const other = vectorOf(b);
  return vectorOf(a).reduce((total, n, i) => total + n * other[i], 0);
};

test("compares by meaning, not by shared words", () => {
  const me = "Built REST services with Node and React for a web app";
  assert.ok(like(me, "Backend developer, JavaScript APIs") > like(me, "Network technician, routers and cabling") + 0.1);
  assert.ok(Math.abs(like(me, me) - 1) < 1e-9);
  assert.equal(like("", me), 0, "an empty text is close to nothing");
});

test("rates jobs when they are collected and again when the resume changes", async () => {
  const pg = drizzle({ client: new PGlite(), schema });
  await migrate(pg, { migrationsFolder: "drizzle" });
  const db = pg as unknown as Db;
  const [source] = await db.insert(schema.sources).values({ provider: "lever", token: "acme", company: "Acme" }).returning();
  const job = (externalId: string, title: string, description: string): RawJob => ({
    externalId, title, description, company: "Acme", url: `https://a.in/${externalId}`, location: "Chennai, India", postedAt: null,
  });
  const run = () => collectSource(db, source, async () => ({ jobs: [job("web", "Web Developer Intern", "React pages and Node APIs"), job("net", "Technical Support Intern", "Routers, switches and cabling")] }));
  const ratings = async () => Object.fromEntries((await db.select().from(schema.jobs)).map((j) => [j.externalId, j.closeness]));
  const setResume = (resume: string) => {
    const data = { ...EMPTY_PROFILE, resume };
    return db.insert(schema.profile).values({ id: 1, data }).onConflictDoUpdate({ target: schema.profile.id, set: { data } });
  };

  await run();
  assert.deepEqual(await ratings(), { web: null, net: null }, "no resume, no rating");

  await setResume("React and TypeScript projects");
  await run();
  const asWebDeveloper = await ratings();
  assert.ok(asWebDeveloper.web! > asWebDeveloper.net!);

  await setResume("Set up switches, routers and office networks");
  await rateOpenJobs(db);
  const asNetworkEngineer = await ratings();
  assert.ok(asNetworkEngineer.net! > asNetworkEngineer.web!);

  await setResume("");
  await rateOpenJobs(db);
  assert.deepEqual(await ratings(), { web: null, net: null });
});
