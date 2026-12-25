import type { Metadata } from "next";
import { Bars, Columns } from "@/components/Charts";
import { TrackerTabs } from "@/components/TrackerTabs";
import { addDays } from "@/lib/agenda";
import { applyFilters, parseFilters, postedTime } from "@/lib/filters";
import { shortDate, today } from "@/lib/format";
import { hasSkill } from "@/lib/match";
import { getAllHistory, getApplications, getJobs, getProfile } from "@/lib/queries";
import type { Status } from "@/lib/types";

export const metadata: Metadata = { title: "Stats" };

/** Counts each value, most common first. */
function tally(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

const link = (key: string, value: string) => `/jobs?${new URLSearchParams({ [key]: value })}`;

export default async function Stats() {
  const me = await getProfile();
  const [jobs, tracked, history] = await Promise.all([getJobs(me), getApplications(), getAllHistory()]);
  const { shown } = applyFilters(jobs, parseFilters({}), me.gradYear);
  const now = today();

  const applied = new Set(tracked.filter((a) => a.status !== "Saved").map((a) => a.jobId));
  const reached = (...stages: Status[]) =>
    new Set(history.filter((h) => applied.has(h.jobId) && stages.includes(h.status)).map((h) => h.jobId)).size;
  const replies = reached("Assessment", "Interview", "Offer", "Rejected");

  const monday = addDays(now, -((new Date(now).getUTCDay() + 6) % 7));
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(monday, (i - 7) * 7));
  const days = Array.from({ length: 14 }, (_, i) => addDays(now, i - 13));
  const label = (day: string, i: number) => (i === 0 || day.endsWith("-01") ? shortDate(day).replace(/ \d{4}$/, "") : String(Number(day.slice(8))));
  const posted = shown.map((j) => today(new Date(postedTime(j))));

  return (
    <>
      <h1 className="title">Tracker</h1>
      <TrackerTabs active="/applications/stats" />
      <div className="grid items-start gap-x-12 gap-y-10 xl:grid-cols-2">
        <section>
          <h2 className="heading border-b-2 border-ink pb-2">Your applications</h2>
          {applied.size === 0 ? (
            <p className="mt-3">Nothing yet. Mark a job as Applied and your numbers will show here.</p>
          ) : (
            <>
              <p className="mt-3">
                {replies} of {applied.size} got a reply.
              </p>
              <Bars
                rows={[
                  { label: "Applied", value: applied.size },
                  ...(["Assessment", "Interview", "Offer", "Rejected"] as const).map((s) => ({ label: s, value: reached(s) })),
                ]}
              />
              <h3 className="mt-6 font-medium">Applications by week</h3>
              <Columns
                rows={weeks.map((w) => ({
                  name: `Week of ${shortDate(w)}`,
                  label: shortDate(w).replace(/ \d{4}$/, ""),
                  value: tracked.filter((a) => applied.has(a.jobId) && a.appliedOn && a.appliedOn >= w && a.appliedOn < addDays(w, 7)).length,
                }))}
              />
            </>
          )}
        </section>
        <section>
          <h2 className="heading border-b-2 border-ink pb-2">Open jobs that fit you</h2>
          <p className="mt-3">{shown.length} open now, by the day they were posted. Closed jobs are not counted.</p>
          <Columns rows={days.map((d, i) => ({ name: shortDate(d), label: label(d, i), value: posted.filter((p) => p === d).length }))} />
        </section>
        <section>
          <h2 className="heading border-b-2 border-ink pb-2">Skills these jobs ask for</h2>
          <Bars
            rows={tally(shown.flatMap((j) => [...j.skills, ...j.preferredSkills]))
              .slice(0, 15)
              .map((r) => ({ ...r, href: link("skill", r.label), note: hasSkill(r.label, me.skills) ? undefined : "Not in your profile" }))}
          />
        </section>
        <div className="grid gap-10">
          <section>
            <h2 className="heading border-b-2 border-ink pb-2">Where they are</h2>
            <Bars rows={tally(shown.flatMap((j) => j.cities)).slice(0, 10).map((r) => ({ ...r, href: link("city", r.label) }))} />
          </section>
          <section>
            <h2 className="heading border-b-2 border-ink pb-2">Kinds of work</h2>
            <Bars rows={tally(shown.flatMap((j) => j.roles)).map((r) => ({ ...r, href: link("role", r.label) }))} />
          </section>
        </div>
      </div>
    </>
  );
}
