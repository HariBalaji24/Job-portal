import { collectAll } from "@/collect/collect";
import { getDb } from "@/db";
import { isSchedulerKey } from "@/lib/session";

export const maxDuration = 300;

/** Called every few hours by the scheduler. See the README. */
export async function POST(request: Request) {
  if (!isSchedulerKey(request.headers.get("authorization")?.replace(/^Bearer /, ""))) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  const results = await collectAll(getDb());
  const failed = results.filter((r) => !r.ok);
  return Response.json({
    checked: results.length,
    added: results.reduce((n, r) => n + r.added, 0),
    closed: results.reduce((n, r) => n + r.expired, 0),
    failed: failed.map((r) => r.source),
  });
}
