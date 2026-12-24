import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "career-radar";
export const SESSION_DAYS = 60;

function password() {
  const value = process.env.APP_PASSWORD;
  // There is no lockout, so the password itself has to be unguessable.
  if (!value || value.length < 16) throw new Error("APP_PASSWORD must be set to at least 16 characters.");
  return value;
}

const digest = (value: string) => createHash("sha256").update(value).digest();
const sign = (expires: string) => createHmac("sha256", digest(`session:${password()}`)).update(expires).digest("hex");
// Hashing first gives equal lengths, which timingSafeEqual needs.
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export const isPassword = (attempt: string) => same(attempt, password());

/** Lets the scheduler start a collection and nothing else. Off until CRON_SECRET is set. */
export function isSchedulerKey(attempt: string | undefined) {
  const key = process.env.CRON_SECRET;
  return Boolean(attempt && key && key.length >= 16 && same(attempt, key));
}

/** Changing APP_PASSWORD signs every device out. */
export function createToken(now = Date.now()) {
  const expires = String(now + SESSION_DAYS * 864e5);
  return `${expires}.${sign(expires)}`;
}

export function isValidToken(token: string | undefined, now = Date.now()) {
  const [expires, signature] = token?.split(".") ?? [];
  return Boolean(expires && signature && Number(expires) > now && same(signature, sign(expires)));
}
