import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { creditFor } from "@/collect/providers";
import { SavedResume } from "@/components/SavedResume";
import { TrackForm } from "@/components/TrackForm";
import { closesLabel } from "@/lib/agenda";
import { BY_HAND } from "@/lib/by-hand";
import { ago, experienceLabel, inDays, placeLabel, shortDate } from "@/lib/format";
import { eligibility, match } from "@/lib/match";
import { getHistory, getJob, getProfile } from "@/lib/queries";
import { needsOwnResume, versionOf } from "@/lib/tailor";

const load = cache((id: string) => getJob(Number(id)));

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const job = await load((await params).id);
  return { title: job ? `${job.title} at ${job.companyName}` : "Job not found" };
}

const VERDICT_TEXT = {
  Eligible: "You meet every requirement this posting states",
  "Not eligible": "You do not meet a stated requirement",
  Unknown: "Check these before you apply",
};
const CHECK_TEXT = { Eligible: "Meets it", "Not eligible": "Does not meet it", Unknown: "Check" };
const COLOR = { Eligible: "text-good", "Not eligible": "text-bad", Unknown: "text-ink" };

export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const [job, me] = await Promise.all([load((await params).id), getProfile()]);
  if (!job) notFound();
  const byHand = job.provider === BY_HAND;
  const { verdict, checks } = eligibility(job, me);
  const m = match(job, me);
  const ownResume = job.application?.resume ? "edit" : needsOwnResume(me.resume, job) ? "new" : null;
  const history = job.application ? await getHistory(job.id) : [];

  return (
    <>
      <Link href="/jobs" className="link">
        All jobs
      </Link>
      <h1 className="title mt-3 max-w-3xl">{job.title}</h1>
      <p className="mt-2 text-xl">
        {job.companyName}, <span className="text-mute">{placeLabel(job)}</span>
      </p>
      <p className="mt-2 flex flex-wrap gap-x-5 text-mute">
        <span className="text-ink">{experienceLabel(job)}</span>
        {job.salary && <span className="text-ink">{job.salary}</span>}
        {job.postedAt && <span>Posted {ago(job.postedAt)}</span>}
        <span>{byHand ? `Added by you ${ago(job.firstSeenAt)}` : `Last seen open ${ago(job.lastVerifiedAt)}`}</span>
        {job.deadline && <span className="font-medium text-ink">{closesLabel(job.provider)} {inDays(job.deadline)}, {shortDate(job.deadline)}</span>}
      </p>
      {job.expiredAt && (
        <p className="mt-4 rounded-md bg-mango px-4 py-3 font-medium text-[#16204a]">
          This job is no longer listed by the company. It closed around {shortDate(job.expiredAt)}.
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <a href={job.url} target="_blank" rel="noopener" className="btn btn-main">
          {creditFor(job.provider) ? `Apply through ${creditFor(job.provider)}` : "Open the application page"}
        </a>
        <Link href={ownResume ? `/jobs/${job.id}/resume` : "/resume"} className="btn">
          {ownResume === "edit" ? "Edit your resume for this job" : ownResume ? "Get the resume for this job" : "Your resume"}
        </Link>
      </div>
      <p className="mt-2 max-w-prose text-mute">
        {ownResume === "edit" ? (
          "You saved a resume for this job, so send that one."
        ) : ownResume ? (
          "Another of your projects fits this job better, so it is worth its own version."
        ) : (
          <>
            <SavedResume version={versionOf(me.resume)} />{" "}
            <Link href={`/jobs/${job.id}/resume`} className="link">
              Change it for this job
            </Link>
          </>
        )}
      </p>

      <div className="mt-10 grid items-start gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="grid gap-10 xl:order-last">
          <section>
            <h2 className="heading border-b-2 border-ink pb-2">Your application</h2>
            <div className="mt-4">
              <TrackForm jobId={job.id} application={job.application} byHand={byHand} />
            </div>
            {history.length > 1 && (
              <p className="mt-3 text-mute">{history.map((h) => `${h.status} ${shortDate(h.at)}`).join(", then ")}</p>
            )}
          </section>
          <section>
            <h2 className="heading border-b-2 border-ink pb-2">Eligibility</h2>
            <p className={`mt-3 font-medium ${COLOR[verdict]}`}>
              {checks.length ? VERDICT_TEXT[verdict] : "The posting states no experience, batch, branch or CGPA rules"}
            </p>
            {checks.length > 0 && (
              <table className="mt-2 w-full text-left">
                <thead className="text-mute">
                  <tr>
                    <th className="py-1 pr-3 font-normal">Rule</th>
                    <th className="py-1 pr-3 font-normal">Asks for</th>
                    <th className="py-1 pr-3 font-normal">You</th>
                    <th className="py-1 font-normal">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {checks.map((c) => (
                    <tr key={c.label} className="align-top">
                      <th className="py-2 pr-3 font-medium">{c.label}</th>
                      <td className="py-2 pr-3">{c.asks}</td>
                      <td className="py-2 pr-3">{c.have}</td>
                      <td className={`py-2 font-medium ${COLOR[c.verdict]}`}>{CHECK_TEXT[c.verdict]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section>
            <h2 className="heading border-b-2 border-ink pb-2">Match score {m.score}</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-2">
              {m.parts.map((p) => (
                <div key={p.label} className="contents">
                  <dt>{p.label}</dt>
                  <dd className="h-2.5 rounded-sm bg-line" aria-hidden="true">
                    <div className="h-full rounded-sm bg-deep" style={{ width: `${(p.points / p.of) * 100}%` }} />
                  </dd>
                  <dd className="text-right tabular-nums">
                    {p.points} of {p.of}
                  </dd>
                </div>
              ))}
            </dl>
            {[
              ["You have", m.have],
              ["Missing", m.missing],
              ["Missing, but only preferred", m.missingPreferred],
            ].map(([label, list]) =>
              list.length ? (
                <p key={label as string} className="mt-3">
                  <span className="font-medium">{label}:</span> {(list as string[]).join(", ")}
                </p>
              ) : null,
            )}
          </section>
        </div>
        <section>
          <h2 className="heading border-b-2 border-ink pb-2">The posting</h2>
          <p className="mt-4 max-w-prose break-words whitespace-pre-line">{job.description || (byHand ? "You did not paste a description." : "The company gave no description.")}</p>
        </section>
      </div>
    </>
  );
}
