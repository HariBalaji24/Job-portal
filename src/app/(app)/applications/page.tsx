import type { Metadata } from "next";
import Link from "next/link";
import { AddJob } from "@/components/AddJob";
import { TrackerTabs } from "@/components/TrackerTabs";
import { closesLabel } from "@/lib/agenda";
import { inDays, shortDate } from "@/lib/format";
import { getApplications } from "@/lib/queries";
import { STATUSES } from "@/lib/types";

export const metadata: Metadata = { title: "Tracker" };

export default async function Applications() {
  const all = await getApplications();
  const groups = STATUSES.map((status) => ({ status, items: all.filter((a) => a.status === status) }));
  return (
    <>
      <h1 className="title">Tracker</h1>
      <TrackerTabs active="/applications" />
      <AddJob open={all.length === 0} />
      {all.length === 0 ? (
        <p className="mt-6 max-w-prose">
          Nothing tracked yet. Save a job from the{" "}
          <Link href="/jobs" className="link">
            job list
          </Link>{" "}
          and it will appear here.
        </p>
      ) : (
        <div className="mt-8 grid gap-10">
          {groups
            .filter((g) => g.items.length)
            .map((g) => (
              <section key={g.status}>
                <h2 className="heading border-b-2 border-ink pb-2">
                  {g.status} ({g.items.length})
                </h2>
                <ul className="divide-y divide-line">
                  {g.items.map((a) => (
                    <li key={a.jobId} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
                      <div className="min-w-0 basis-72 grow">
                        <Link href={`/jobs/${a.jobId}`} className="text-xl leading-tight font-semibold underline-offset-4 hover:underline">
                          {a.title}
                        </Link>
                        <p>
                          {a.companyName}
                          {a.expiredAt && <span className="text-bad"> (no longer listed)</span>}
                        </p>
                        {a.notes && <p className="line-clamp-2 text-mute">{a.notes}</p>}
                      </div>
                      <div className="text-mute sm:text-right">
                        {a.nextStepOn && (
                          <p className="font-medium text-ink">
                            {a.nextStep || "Next step"} {inDays(a.nextStepOn)}
                          </p>
                        )}
                        {a.status === "Saved" && a.deadline && <p className="font-medium text-ink">{closesLabel(a.provider)} {inDays(a.deadline)}</p>}
                        {a.appliedOn && <p>Applied {shortDate(a.appliedOn)}</p>}
                        {a.resume && (
                          <Link href={`/jobs/${a.jobId}/resume`} className="link">
                            Resume used
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
    </>
  );
}
