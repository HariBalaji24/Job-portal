import Link from "next/link";
import { creditFor } from "@/collect/providers";
import { closesLabel } from "@/lib/agenda";
import { closing, postedTime } from "@/lib/filters";
import { ago, experienceLabel, inDays, placeLabel } from "@/lib/format";
import type { JobItem } from "@/lib/open-jobs";
import { TrackButton } from "./TrackButton";

const COLOR = { Eligible: "text-good", Unknown: "text-mute", "Not eligible": "text-bad" };

/** The verdict and the rule behind it. The years are not repeated, because the row shows them already. */
function verdictText({ verdict, stretch, reason, minYears, myAnswer }: JobItem) {
  if (myAnswer) return `${verdict}, you checked`;
  const name = verdict === "Unknown" ? "Eligibility unknown" : stretch ? "Stretch, a little over your level" : verdict;
  if (!reason || stretch) return name;
  if (reason.label !== "Experience") return `${name}. ${reason.label}: ${reason.asks}`;
  return minYears === null && reason.asks !== "Not stated" ? `${name}. ${reason.asks}` : name;
}

export function JobRow({ job }: { job: JobItem }) {
  const total = job.have.length + job.missing.length;
  return (
    <article className="flex gap-4 py-4">
      <p className="w-11 shrink-0 text-center" aria-label={`Match score ${job.score} out of 100`}>
        <span className="block text-3xl leading-none font-bold [font-stretch:80%]">{job.score}</span>
        <span className="text-sm text-mute">match</span>
      </p>
      <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 basis-80 grow">
          <h3 className="text-xl leading-tight font-semibold">
            <Link href={`/jobs/${job.id}`} className="underline-offset-4 hover:underline">
              {job.title}
            </Link>
          </h3>
          <p className="mt-0.5">
            {job.companyName}, <span className="text-mute">{placeLabel(job)}</span>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 text-mute">
            <span className={job.employment === "Internship" ? "rounded-sm bg-mango px-1.5 font-medium text-[#16204a]" : "text-ink"}>
              {experienceLabel(job)}
            </span>
            <span className={`font-medium ${COLOR[job.verdict]}`}>{verdictText(job)}</span>
            {job.gradYears.length > 0 && <span>{job.gradYears.join(", ")} graduates</span>}
            {job.salary && <span>{job.salary}</span>}
            <span>{ago(new Date(postedTime(job)))}</span>
            {creditFor(job.provider) && (
              <a href={job.url} target="_blank" rel="noopener" className="underline underline-offset-4">
                From {creditFor(job.provider)}
              </a>
            )}
            {job.deadline && (
              <span className={closing(job) === "soon" ? "font-medium text-ink" : undefined}>
                {closesLabel(job.provider)} {inDays(job.deadline)}
              </span>
            )}
          </p>
          {total > 0 && (
            <p className="mt-1 text-mute">
              <span className="text-ink">
                {job.have.length} of {total} skills
              </span>
              {job.missing.length > 0 && `. Missing ${job.missing.slice(0, 4).join(", ")}${job.missing.length > 4 ? ` and ${job.missing.length - 4} more` : ""}`}
            </p>
          )}
        </div>
        <TrackButton jobId={job.id} status={job.status} name={`${job.title} at ${job.companyName}`} />
      </div>
    </article>
  );
}
