import { ageLabel, hoursBetween, levelLabel, placeLabel } from "@/lib/format";
import type { Job } from "@/lib/types";

type Props = {
  job: Job;
  now: string;
  mySkills: string[];
  saved: boolean;
  onToggleSave: (job: Job) => void;
};

export function JobRow({ job, now, mySkills, saved, onToggleSave }: Props) {
  const have = job.skills.filter((s) => mySkills.includes(s));
  return (
    <article className="flex flex-wrap items-start gap-x-6 gap-y-3 py-4">
      <div className="min-w-0 flex-1 basis-72">
        <h3 className="text-xl leading-tight font-semibold">{job.title}</h3>
        <p className="mt-1">
          {job.company}, <span className="text-mute">{placeLabel(job)}</span>
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 text-mute">
          <span className={job.internship ? "rounded-sm bg-mango px-1.5 font-medium text-ink" : "font-medium text-ink"}>
            {levelLabel(job)}
          </span>
          <span>{ageLabel(hoursBetween(job.postedAt, now))}</span>
        </p>
        {job.skills.length > 0 && (
          <p className="mt-1 text-mute">
            {mySkills.length > 0 && (
              <span className="font-medium text-ink">
                You have {have.length} of {job.skills.length} skills:{" "}
              </span>
            )}
            {job.skills.map((s, i) => (
              <span key={s}>
                {i > 0 && ", "}
                <span className={have.includes(s) ? "font-semibold text-ink" : ""}>{s}</span>
              </span>
            ))}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          aria-pressed={saved}
          aria-label={`${saved ? "Unsave" : "Save"} ${job.title} at ${job.company}`}
          onClick={() => onToggleSave(job)}
          className="min-h-11 cursor-pointer rounded-md border border-deep px-4 font-medium hover:bg-sky aria-pressed:bg-ice"
        >
          {saved ? "Saved" : "Save"}
        </button>
        {job.url && (
          <a
            href={job.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${job.title} at ${job.company} (opens in a new tab)`}
            className="flex min-h-11 items-center rounded-md bg-deep px-4 font-medium text-white hover:bg-ink"
          >
            View and apply
          </a>
        )}
      </div>
    </article>
  );
}
