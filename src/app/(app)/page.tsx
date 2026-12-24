import type { Metadata } from "next";
import Link from "next/link";
import { JobRow } from "@/components/JobRow";
import { Radar } from "@/components/Radar";
import { applyFilters, parseFilters, postedLately } from "@/lib/filters";
import { daysUntil, experienceLabel, inDays, placeLabel } from "@/lib/format";
import { getApplications, getJobs, getProfile } from "@/lib/queries";

export const metadata: Metadata = { title: "Today" };

const FOLLOW_UP_DAYS = 10;
/** More marks than this crowd the radar. */
const SHOWN = 60;

export default async function Today() {
  const me = await getProfile();
  const [jobs, applied] = await Promise.all([getJobs(me), getApplications()]);
  const { shown } = applyFilters(jobs, parseFilters({}), me.gradYear);
  const fresh = postedLately(shown);
  const open = shown.filter((j) => !j.status);

  const agenda = applied
    .flatMap((a) => {
      const items: { key: string; day: string; text: string; id: number }[] = [];
      const what = `${a.title} at ${a.companyName}`;
      if (a.nextStepOn) items.push({ key: `n${a.jobId}`, id: a.jobId, day: a.nextStepOn, text: `${a.nextStep || a.status}: ${what}` });
      if (a.status === "Saved" && a.deadline) items.push({ key: `d${a.jobId}`, id: a.jobId, day: a.deadline, text: `Applications close: ${what}` });
      return items;
    })
    .filter((i) => daysUntil(i.day) >= 0 && daysUntil(i.day) <= 14)
    .sort((a, b) => a.day.localeCompare(b.day));
  const quiet = applied.filter(
    (a) => a.status === "Applied" && !a.nextStepOn && a.appliedOn && -daysUntil(a.appliedOn) >= FOLLOW_UP_DAYS,
  );

  if (jobs.length === 0) {
    return (
      <>
        <h1 className="title">No jobs yet</h1>
        <p className="mt-3 max-w-prose">
          Nothing has been collected so far. Open{" "}
          <Link href="/sources" className="link">
            Sources
          </Link>{" "}
          and choose Check all boards now.
        </p>
      </>
    );
  }

  return (
    <div className="grid items-start gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section>
        <h1 className="title">
          {fresh.length === 0
            ? "Nothing new since yesterday"
            : `${fresh.length} ${fresh.length === 1 ? "opening" : "openings"} posted since yesterday`}
        </h1>
        <p className="mt-3 max-w-prose text-mute">
          {shown.length} open jobs fit your profile. {open.length > SHOWN && `These are the best ${SHOWN}. `}The closer a mark is
          to the centre, the better it matches.
        </p>
        <Radar
          blips={open.slice(0, SHOWN).map((j) => ({
            id: j.id,
            title: j.title,
            companyName: j.companyName,
            place: placeLabel(j),
            level: experienceLabel(j),
            score: j.score,
            role: j.roles[0],
            internship: j.employment === "Internship",
          }))}
        />
      </section>
      <div className="grid gap-10">
        {(agenda.length > 0 || quiet.length > 0) && (
          <section>
            <h2 className="heading border-b-2 border-ink pb-2">Needs your attention</h2>
            <ul className="divide-y divide-line">
              {agenda.map((i) => (
                <li key={i.key} className="flex justify-between gap-4 py-3">
                  <Link href={`/jobs/${i.id}`} className="underline-offset-4 hover:underline">
                    {i.text}
                  </Link>
                  <span className="shrink-0 font-medium">{inDays(i.day)}</span>
                </li>
              ))}
              {quiet.map((a) => (
                <li key={`q${a.jobId}`} className="flex justify-between gap-4 py-3">
                  <Link href={`/jobs/${a.jobId}`} className="underline-offset-4 hover:underline">
                    Follow up: {a.title} at {a.companyName}
                  </Link>
                  <span className="shrink-0 text-mute">applied {inDays(a.appliedOn!)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <div className="flex items-baseline justify-between border-b-2 border-ink pb-2">
            <h2 className="heading">Best matches</h2>
            <Link href="/jobs" className="link">
              See all jobs
            </Link>
          </div>
          <ul className="divide-y divide-line">
            {open.slice(0, 6).map((job) => (
              <li key={job.id}>
                <JobRow job={job} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
