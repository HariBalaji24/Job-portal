import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "../db/index.ts";
import * as schema from "../db/schema.ts";
import { deviceName, signIn, TRIES } from "./login.ts";
import { sessionId } from "./session.ts";

const RIGHT = "a-long-test-password";
process.env.APP_PASSWORD = RIGHT;

async function setup() {
  const pg = drizzle({ client: new PGlite(), schema });
  await migrate(pg, { migrationsFolder: "drizzle" });
  return pg as unknown as Db;
}

test("too many wrong passwords lock that address for 15 minutes, and no other", async () => {
  const db = await setup();
  const attempt = (password: string, address = "203.0.113.7") => signIn(db, password, address, "Test");
  const older = (minutes: number) => db.update(schema.loginAttempts).set({ at: sql`${schema.loginAttempts.at} - make_interval(mins => ${minutes}::int)` });

  for (let left = TRIES - 1; left >= 0; left--) assert.deepEqual(await attempt("wrong"), { triesLeft: left });
  assert.deepEqual(await attempt(RIGHT), { waitMinutes: 15 }, "the right password waits too");
  assert.ok("token" in (await attempt(RIGHT, "203.0.113.8")), "you can still get in from elsewhere");

  await older(10);
  assert.deepEqual(await attempt("wrong"), { waitMinutes: 5 });
  await older(5);
  const allowed = await attempt(RIGHT);
  assert.ok("token" in allowed, "tries while locked do not make the wait longer");
  assert.deepEqual(await attempt("wrong"), { triesLeft: TRIES - 1 }, "a right password clears the count");

  const [row] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, sessionId(allowed.token)!));
  assert.equal(row.device, "Test");
  const { rows } = (await db.execute(sql`select who from login_attempts`)) as unknown as { rows: { who: string }[] };
  assert.ok(rows.every((r) => !r.who.includes("203.0")), "no address is kept");
});

test("names a device from what its browser says", () => {
  assert.equal(deviceName("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36"), "Chrome on Android");
  assert.equal(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"), "Safari on iPhone");
  assert.equal(deviceName("curl/8"), "A browser");
});

test("every table is closed to Supabase's public API", async () => {
  const db = await setup();
  const { rows } = (await db.execute(sql`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)) as unknown as { rows: unknown[] };
  assert.deepEqual(rows, []);
});

// Reads the source, so a new page, query or action cannot forget the check.
test("every query and action checks the session before it does anything", () => {
  const open = ["login", "logout"];
  for (const file of ["src/lib/queries.ts", "src/app/actions.ts"]) {
    const functions = [...readFileSync(file, "utf8").matchAll(/^export async function (\w+)[\s\S]*?\{\n\s*(.*)/gm)];
    assert.ok(functions.length > 5, file);
    for (const [, name, first] of functions) if (!open.includes(name)) assert.match(first, /await requireUser\(\);/, `${name} in ${file}`);
  }
});

test("pages and downloads reach the database only through the checked queries", () => {
  const all = readdirSync("src/app", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));
  const files = all.filter((f) => !/actions\.ts$|api\/collect/.test(f)).map((f) => `src/app/${f}`);
  assert.ok(files.length > 12);
  for (const file of files) assert.doesNotMatch(readFileSync(file, "utf8"), /@\/db|getDb/, file);
  assert.deepEqual(all.filter((f) => /route\.ts$/.test(f)).sort(), ["(app)/jobs/[id]/resume/pdf/route.ts", "(app)/resume/pdf/route.ts", "api/collect/route.ts"]);
});
