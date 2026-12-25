import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import { loginAttempts, sessions } from "../db/schema.ts";
import { addressKey, createToken, isPassword } from "./session.ts";

/** Wrong passwords allowed from one address in any 15 minutes. */
export const TRIES = 5;
export const WINDOW_MINUTES = 15;

export type SignIn = { token: string } | { triesLeft: number } | { waitMinutes: number };

/** Checks the password. After too many wrong ones, even the right one has to wait. */
export async function signIn(db: Db, password: string, address: string, device: string): Promise<SignIn> {
  const who = addressKey(address);
  return db.transaction(async (tx) => {
    // One at a time for each address, so a burst of tries cannot get past the count.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${who}))`);
    const wrong = await tx
      .select({ left: sql<number>`extract(epoch from ${loginAttempts.at} + make_interval(mins => ${WINDOW_MINUTES}::int) - now())::float` })
      .from(loginAttempts)
      .where(and(eq(loginAttempts.who, who), gt(loginAttempts.at, sql`now() - make_interval(mins => ${WINDOW_MINUTES}::int)`)))
      .orderBy(desc(loginAttempts.at))
      .limit(TRIES);
    if (wrong.length >= TRIES) return { waitMinutes: Math.max(1, Math.ceil(wrong.at(-1)!.left / 60)) };

    if (!isPassword(password)) {
      await tx.insert(loginAttempts).values({ who });
      return { triesLeft: TRIES - 1 - wrong.length };
    }
    await tx.delete(loginAttempts).where(eq(loginAttempts.who, who));
    await tx.delete(loginAttempts).where(lt(loginAttempts.at, sql`now() - interval '1 day'`));
    await tx.delete(sessions).where(lt(sessions.expiresAt, sql`now()`));
    const { id, expiresAt, token } = createToken();
    await tx.insert(sessions).values({ id, expiresAt, device });
    return { token };
  });
}

/** "Chrome on Android", from what the browser says about itself. */
export function deviceName(userAgent: string) {
  const find = (names: [string, RegExp][]) => names.find(([, re]) => re.test(userAgent))?.[0];
  const browser = find([["Edge", /Edg/], ["Samsung Internet", /SamsungBrowser/], ["Firefox", /Firefox|FxiOS/], ["Chrome", /Chrome|CriOS/], ["Safari", /Safari/]]);
  const system = find([["Android", /Android/], ["iPhone", /iPhone/], ["iPad", /iPad/], ["Windows", /Windows/], ["Mac", /Mac OS/], ["Linux", /Linux/]]);
  return [browser ?? "A browser", system].filter(Boolean).join(" on ");
}
