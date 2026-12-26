import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { creditFor } from "@/collect/providers";
import { HrMessage } from "@/components/HrMessage";
import { SavedResume } from "@/components/SavedResume";
import { SettleIt } from "@/components/SettleIt";
import { TrackForm } from "@/components/TrackForm";
import { closesLabel } from "@/lib/agenda";
import { openQuestions, questionFor } from "@/lib/ask";
import { BY_HAND } from "@/lib/by-hand";
import { ago, experienceLabel, inDays, listedAs, placeLabel, shortDate } from "@/lib/format";
import { hrFacts } from "@/lib/hr";
import { eligibility, match } from "@/lib/match";
import { getHistory, getJob, getProfile } from "@/lib/queries";
import { needsOwnResume, skillProof, suitability, versionOf, type SkillProof } from "@/lib/tailor";

const load = cache((id: string) => getJob(Number(id)));

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const job = await load((await params).id);
  return { title: job ? `${job.title} at ${job.companyName}` : "Job not found" };
}

const VERDICT_TEXT = {
  Eligible: "Eligible. You meet every rule this posting states.",
  "Not eligible": "Not eligible. You do not meet a rule this posting states.",
  Unknown: "Unknown. The posting does not settle it, so check before you apply.",
};
const CHECK_TEXT = { Eligible: "Meets it", "Not eligible": "Does not meet it", Unknown: "Check" };
const COLOR = { Eligible: "text-good", "Not eligible": "text-bad", Unknown: "text-ink" };
const SUITS = {
  Strong: "Strong. Your resume shows most of the skills it needs.",
  Fair: "Fair. Your resume shows some of the skills it needs.",
  Weak: "Weak. Your resume shows few of the skills it needs.",
  "Cannot tell": "Cannot tell. The posting names too few skills to judge by.",
};

const Quote = ({ children }: { children: string }) => (
  <blockquote className="mt-1 max-w-prose border-l-2 border-line pl-3 break-words text-mute">“{children}”</blockquote>
);

function Skill({ proof: p }: { proof: SkillProof }) {
  const have = p.mine !== null;
  return (
    <li className="py-2">
      <p>
        <span className="font-medium">{p.skill}</span>
        {p.preferred && <span className="text-mute"> (preferred)</span>}{" "}
        <span className={have ? "text-good" : "text-bad"}>{have ? (p.mine === p.skill ? "You have it" : `You have ${p.mine}`) : "Missing"}</span>
        {have && (
          <span className="text-mute">
            {p.shownIn.length ? `, shown in ${p.shownIn.join(" and ")}` : p.inResume ? ", on your resume but no project shows it" : ", in your profile but not on your resume"}
          </span>
        )}
      </p>
      {p.asked && <Quote>{p.asked}</Quote>}
    </li>
  );
}

export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const [job, me] = await Promise.all([load((await params).id), getProfile()]);
  if (!job) notFound();
  const byHand = job.provider === BY_HAND;
  const { verdict, stretch, checks, unstated } = eligibility(job, me);
  const m = match(job, me);
  const proofs = skillProof(me.resume, job, me.skills);
  const suits = suitability(me.resume, job);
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
      {listedAs(job.location) && <p className="text-mute">The company lists it under “{listedAs(job.location)}”, but its text names this place. Ask before you apply.</p>}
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
          "Another of your projects fits this job better, so its version puts that one first."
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
            <h2 className="heading border-b-2 border-ink pb-2">Can you apply?</h2>
            <p className={`mt-3 font-medium ${COLOR[verdict]}`}>
              {job.myAnswer ? `${verdict}. You checked this yourself. The posting says:` : stretch ? "A stretch. It asks for a little more experience than you have, and nothing else rules you out." : VERDICT_TEXT[verdict]}
            </p>
            <ul className="mt-2 divide-y divide-line">
              {checks.map((c) => (
                <li key={c.label} className="py-2">
                  <p>
                    <span className="font-medium">{c.label}:</span> {c.asks}. You: {c.have}.{" "}
                    <span className={`font-medium ${COLOR[c.verdict]}`}>{CHECK_TEXT[c.verdict]}</span>
                  </p>
                  {c.quotes.map((quote) => (
                    <Quote key={quote}>{quote}</Quote>
                  ))}
                </li>
              ))}
            </ul>
            {unstated.length > 0 && <p className="mt-2 text-mute">The posting does not name a {unstated.join(" or a ")}.</p>}
            {(job.myAnswer || stretch || verdict === "Unknown") && <SettleIt jobId={job.id} answer={job.myAnswer} question={questionFor(job, me, checks, unstated)} />}
          </section>
          <section>
            <h2 className="heading border-b-2 border-ink pb-2">Your application</h2>
            <div className="mt-4">
              <TrackForm jobId={job.id} application={job.application} byHand={byHand} />
            </div>
            {history.length > 1 && (
              <p className="mt-3 text-mute">{history.map((h) => `${h.status} ${shortDate(h.at)}`).join(", then ")}</p>
            )}
          </section>
          {me.resume.trim() && !job.expiredAt && (verdict !== "Not eligible" || stretch) && (
            <section>
              <h2 className="heading border-b-2 border-ink pb-2">Message to HR</h2>
              {!me.results.trim() && (
                <p className="mt-3">
                  Add results with numbers in{" "}
                  <Link href="/settings" className="link">
                    Profile
                  </Link>
                  , so these messages can show what your projects achieved.
                </p>
              )}
              <HrMessage facts={hrFacts(job, me, openQuestions(job, me, checks, unstated)[0] ?? "Is this role still open?")} />
            </section>
          )}
          <section>
            <h2 className="heading border-b-2 border-ink pb-2">Your skills against it</h2>
            <p className="mt-3 font-medium">
              {job.skills.length ? `You have ${m.have.length} of the ${job.skills.length} it asks for` : "The posting names no skills that this app knows"}
            </p>
            {m.missing.length > 0 && <p className="mt-1">Missing: {m.missing.join(", ")}</p>}
            {m.missingPreferred.length > 0 && <p className="mt-1 text-mute">Missing, but only preferred: {m.missingPreferred.join(", ")}</p>}
            {proofs.length > 0 && (
              <details className="mt-1">
                <summary className="min-h-11 cursor-pointer py-2 font-medium">Show the proof for each skill</summary>
                <ul className="divide-y divide-line">
                  {proofs.map((p) => (
                    <Skill key={p.skill} proof={p} />
                  ))}
                </ul>
              </details>
            )}
          </section>
          {me.resume.trim() && (
            <section>
              <h2 className="heading border-b-2 border-ink pb-2">Your resume for it</h2>
              <p className="mt-3 font-medium">{SUITS[suits.level]}</p>
              {suits.asked > 0 && (
                <p className="mt-1 text-mute">
                  It names {suits.named} of the {suits.asked} needed {suits.asked === 1 ? "skill" : "skills"}. This says nothing about whether you may apply.
                </p>
              )}
            </section>
          )}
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
            <p className="mt-3 text-mute">The score only sets the order of your list. The company does not see or use it.</p>
          </section>
        </div>
        <section>
          <h2 className="heading border-b-2 border-ink pb-2">The posting</h2>
          <p className="mt-4 max-w-prose break-words whitespace-pre-line">{job.description || (byHand ? "You did not paste a description." : "The company published no description for this job, only the title. Open its page to learn more.")}</p>
        </section>
      </div>
    </>
  );
}
