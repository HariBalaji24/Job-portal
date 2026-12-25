import { and, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "../db/index.ts";
import { sessions } from "../db/schema.ts";
import { COOKIE, sessionId } from "./session.ts";

/** The session's id. Sends anyone who is not signed in to the login page. Runs once for each page. */
export const requireUser = cache(async (): Promise<string> => {
  const id = sessionId((await cookies()).get(COOKIE)?.value);
  if (id) {
    const [row] = await getDb()
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, sql`now()`)));
    if (row) return row.id;
  }
  redirect("/login");
});
