import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY_TYPES } from "@/collect/companies";
import { FilterForm } from "@/components/FilterForm";
import { JobRow } from "@/components/JobRow";
import { BRANCH_NAMES } from "@/lib/requirements";
import { applyFilters, BATCHES, parseFilters, VIEWS } from "@/lib/filters";
import { getJobs, getProfile } from "@/lib/queries";
import { ALL_SKILLS } from "@/lib/skills";
import { EMPLOYMENT, ROLES, WORK_MODES } from "@/lib/types";

export const metadata: Metadata = { title: "Jobs" };

const PAGE = 30;

export default async function Jobs({ searchParams }: PageProps<"/jobs">) {
  const params = await searchParams;
  const f = parseFilters(params);
  const me = await getProfile();
  const jobs = await getJobs(me, f.q);
  const { shown, hidden } = applyFilters(jobs, f, me.gradYear);
  const limit = Math.max(PAGE, Math.min(Number(params.show) || PAGE, 2000));

  const href = (change: Record<string, string>) => {
    const next = new URLSearchParams(
      Object.entries({ ...f, view: f.view === "all" ? "" : f.view, ...change }).filter(([, v]) => v),
    );
    return next.size ? `/jobs?${next}` : "/jobs";
  };
  const used = (options: readonly string[], values: string[]) => options.filter((o) => values.includes(o));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="title">Jobs</h1>
        <Link href="/jobs/portals" className="btn">
          Search other portals
        </Link>
      </div>
      <nav aria-label="Job lists" className="-mx-4 mt-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
        {Object.entries(VIEWS).map(([view, label]) => (
          <Link
            key={view}
            href={href({ view: view === "all" ? "" : view })}
            aria-current={view === f.view ? "page" : undefined}
            className="flex min-h-11 shrink-0 items-center rounded-md px-3 font-medium hover:bg-paper aria-[current=page]:bg-deep aria-[current=page]:text-on-deep"
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-4">
        <FilterForm
          key={JSON.stringify(f)}
          filters={f}
          options={{
            roles: ROLES,
            cities: [...new Set(jobs.flatMap((j) => j.cities).concat(f.city || []))].sort(),
            skills: used(ALL_SKILLS, jobs.flatMap((j) => j.skills).concat(f.skill)),
            types: COMPANY_TYPES,
            companies: [...new Set(jobs.map((j) => j.companyName).concat(f.company || []))].sort((a, b) => a.localeCompare(b)),
            batches: BATCHES,
            branches: BRANCH_NAMES,
            employment: EMPLOYMENT,
            modes: WORK_MODES,
          }}
        />
      </div>
      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-ink pb-2">
        <h2 className="heading">
          {shown.length} {shown.length === 1 ? "job" : "jobs"}
        </h2>
        {hidden > 0 && (
          <p className="text-mute">
            {hidden} hidden by the eligibility filter.{" "}
            <Link href={href({ fit: "all" })} className="link">
              Show them
            </Link>
          </p>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="max-w-prose py-8">
          {f.view === "batch" && !me.gradYear ? (
            <>
              Add your graduation year in{" "}
              <Link href="/settings" className="link">
                Profile
              </Link>{" "}
              to use this list.
            </>
          ) : (
            <>
              No open jobs match these filters.{" "}
              <Link href="/jobs" className="link">
                Clear all filters
              </Link>
            </>
          )}
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.slice(0, limit).map((job) => (
            <li key={job.id}>
              <JobRow job={job} />
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <Link href={href({ show: String(limit + PAGE) })} scroll={false} className="btn w-full">
          Show more jobs
        </Link>
      )}
    </>
  );
}
