import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

/** Wide enough for both the real driver and the in-memory one used in tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const shared = globalThis as unknown as { db?: Db };

export function getDb(): Db {
  if (!shared.db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
    // Supabase's transaction pooler does not support prepared statements.
    shared.db = drizzle({ client: postgres(url, { prepare: false, max: 5, idle_timeout: 20 }), schema });
  }
  return shared.db;
}
