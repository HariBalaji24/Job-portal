import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

// Browsers accept a "__Host-" cookie only over HTTPS and only from this exact site.
export const COOKIE = process.env.NODE_ENV === "production" ? "__Host-career-radar" : "career-radar";
export const SESSION_DAYS = 60;

function password() {
  const value = process.env.APP_PASSWORD;
  if (!value || value.length < 16) throw new Error("APP_PASSWORD must be set to at least 16 characters.");
  return value;
}

const digest = (value: string) => createHash("sha256").update(value).digest();
const sign = (purpose: string, value: string) => createHmac("sha256", digest(`${purpose}:${password()}`)).update(value).digest("hex");
// Hashing first gives equal lengths, which timingSafeEqual needs.
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export const isPassword = (attempt: string) => same(attempt, password());

/** Lets the scheduler start a collection and nothing else. Off until CRON_SECRET is set. */
export function isSchedulerKey(attempt: string | undefined) {
  const key = process.env.CRON_SECRET;
  return Boolean(attempt && key && key.length >= 16 && same(attempt, key));
}

/** Names an internet address without storing it. A home has a whole /64 block of IPv6 addresses, so those count as one. */
export const addressKey = (address: string) =>
  sign("address", address.includes(":") ? address.toLowerCase().split(":").slice(0, 4).join(":") : address);

/** A signed cookie value. It works only while its row in the sessions table exists. */
export function createToken(now = Date.now()) {
  const id = randomUUID();
  const expiresAt = new Date(now + SESSION_DAYS * 864e5);
  const value = `${id}.${expiresAt.getTime()}`;
  return { id, expiresAt, token: `${value}.${sign("session", value)}` };
}

/** The session's id if the cookie is ours and has not expired, or null. Changing APP_PASSWORD voids every cookie. */
export function sessionId(token: string | undefined, now = Date.now()) {
  const [id, expires, signature] = token?.split(".") ?? [];
  return id && signature && Number(expires) > now && same(signature, sign("session", `${id}.${expires}`)) ? id : null;
}
