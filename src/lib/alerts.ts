import { eq, isNull, lt, or, sql } from "drizzle-orm";
import * as webpush from "web-push";
import type { Db } from "../db/index.ts";
import { alerts, devices, events, profile } from "../db/schema.ts";
import { agenda } from "./agenda.ts";
import { daysUntil, inDays, placeLabel, today } from "./format.ts";
import { openJobs, trackedJobs } from "./open-jobs.ts";
import { EMPTY_PROFILE } from "./types.ts";

export type Alert = { title: string; body: string; url: string };
type Device = typeof devices.$inferSelect;
type Keys = { publicKey: string; privateKey: string };
export type Sender = (device: Device, alert: Alert, keys: Keys) => Promise<unknown>;

/** Alerts wait for morning outside these hours, Indian time. */
const FROM_HOUR = 8;
const TO_HOUR = 22;

const push: Sender = ({ endpoint, p256dh, auth }, alert, keys) =>
  webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(alert), {
    // Push services want a contact link for the sender.
    vapidDetails: { subject: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "example.com"}`, ...keys },
    TTL: 86_400,
    timeout: 10_000,
  });

/** The signing keys. They are made on first use and stay in the database. */
export async function alertState(db: Db) {
  const read = () => db.select().from(alerts).limit(1);
  const [state] = await read();
  if (state) return state;
  await db.insert(alerts).values(webpush.generateVAPIDKeys()).onConflictDoNothing();
  return (await read())[0];
}

/** Sends to every device and forgets the ones that turned alerts off. Returns how many got it. */
export async function sendToAll(db: Db, list: Device[], alert: Alert, send: Sender = push) {
  const keys = await alertState(db);
  const sent = await Promise.all(
    list.map(async (device) => {
      try {
        await send(device, alert, keys);
        return true;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.delete(devices).where(eq(devices.endpoint, device.endpoint));
        else console.error("Alert not sent:", status ?? (e instanceof Error ? e.message : e));
        return false;
      }
    }),
  );
  return sent.filter(Boolean).length;
}

/** One alert for new matching jobs, and one a day for dates that are close. */
export async function sendAlerts(db: Db, now = new Date(), send: Sender = push): Promise<Alert[]> {
  const list = await db.select().from(devices);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", timeZone: "Asia/Kolkata" }).format(now));
  if (list.length === 0 || hour < FROM_HOUR || hour >= TO_HOUR) return [];

  const state = await alertState(db);
  const day = today(now);
  const due: Alert[] = [];

  // Marking first means that a crash can lose an alert but never repeats one.
  const [dates] = await db
    .update(alerts)
    .set({ datesSentOn: day })
    .where(or(isNull(alerts.datesSentOn), lt(alerts.datesSentOn, day)))
    .returning();
  if (dates) {
    const near = agenda(await trackedJobs(db), await db.select().from(events)).filter((i) => {
      const left = daysUntil(i.day, day);
      return left === 0 || (left === 1 && i.kind !== "follow-up") || (left === 3 && i.kind === "deadline");
    });
    const line = (i: (typeof near)[number]) => `${inDays(i.day, day)}: ${i.text}`;
    if (near.length) {
      due.push({
        title: near.length === 1 ? "One date coming up" : `${near.length} dates coming up`,
        body: near.slice(0, 4).map(line).join("\n").replace(/^./gm, (c) => c.toUpperCase()),
        url: near.length === 1 && near[0].href?.startsWith("/") ? near[0].href : "/applications/calendar",
      });
    }
  }

  const [claimed] = await db
    .update(alerts)
    .set({ jobsSentAt: now })
    // A JavaScript date has no microseconds, so compare without them.
    .where(sql`date_trunc('milliseconds', ${alerts.jobsSentAt}) = ${state.jobsSentAt.toISOString()}::timestamptz`)
    .returning();
  if (claimed) {
    const [row] = await db.select().from(profile).limit(1);
    const me = { ...EMPTY_PROFILE, ...row?.data };
    const fresh = (await openJobs(db, me))
      .filter((j) => j.firstSeenAt > state.jobsSentAt && !j.status && j.verdict !== "Not eligible" && j.score >= me.alertScore)
      .sort((a, b) => b.score - a.score);
    if (fresh.length === 1) {
      const [j] = fresh;
      due.push({ title: `New job: ${j.title}`, body: `${j.companyName}, ${placeLabel(j)}. Match ${j.score}.`, url: `/jobs/${j.id}` });
    } else if (fresh.length) {
      const more = fresh.length > 3 ? `\nand ${fresh.length - 3} more` : "";
      due.push({
        title: `${fresh.length} new jobs fit you`,
        body: fresh.slice(0, 3).map((j) => `${j.title}, ${j.companyName}`).join("\n") + more,
        url: "/jobs?sort=new",
      });
    }
  }

  for (const alert of due) await sendToAll(db, list, alert, send);
  return due;
}

/** Remembers a device. The first one starts with the jobs found from now on. */
export async function addDevice(db: Db, device: Omit<Device, "addedAt">) {
  await alertState(db);
  if ((await db.select().from(devices).limit(1)).length === 0) await db.update(alerts).set({ jobsSentAt: new Date() });
  await db.insert(devices).values(device).onConflictDoUpdate({ target: devices.endpoint, set: device });
}
