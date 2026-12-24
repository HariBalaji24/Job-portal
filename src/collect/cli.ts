// Run with: npm run collect
import { getDb } from "../db/index.ts";
import { sources } from "../db/schema.ts";
import { collectAll } from "./collect.ts";
import { COMPANIES } from "./companies.ts";

const db = getDb();
await db
  .insert(sources)
  .values(COMPANIES.map(([provider, token, company, companyType]) => ({ provider, token, company, companyType })))
  .onConflictDoNothing();

const results = await collectAll(db, (r) =>
  console.log(
    r.ok ? `ok    ${r.source}: ${r.received} read, ${r.kept} kept, ${r.added} new, ${r.expired} closed` : `FAIL  ${r.source}: ${r.error}`,
  ),
);
const sum = (key: "received" | "kept" | "added" | "expired") => results.reduce((n, r) => n + r[key], 0);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length} sources, ${failed} failed. ${sum("kept")} jobs kept, ${sum("added")} new, ${sum("expired")} closed.`);
// One broken board is normal. Most of them failing means something is wrong here.
process.exit(failed > results.length / 2 ? 1 : 0);
