import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY_TYPES } from "@/collect/companies";
import { creditFor, isProvider, PROVIDERS } from "@/collect/providers";
import { AddSource, RefreshButton, SourceToggle } from "@/components/SourceControls";
import { ago, shortDate } from "@/lib/format";
import { getSources } from "@/lib/queries";

export const metadata: Metadata = { title: "Sources" };
export const maxDuration = 300;

export default async function Sources() {
  const { list, runs } = await getSources();
  const failing = list.filter((s) => s.enabled && s.failures > 0);
  const latest = list.reduce<Date | null>((max, s) => (s.lastSuccessAt && (!max || s.lastSuccessAt > max) ? s.lastSuccessAt : max), null);
  return (
    <>
      <h1 className="title">Sources</h1>
      <p className="mt-3 max-w-prose text-mute">
        {list.length} job boards, read through their public APIs and career pages.{" "}
        {latest ? `Last checked ${ago(latest)}.` : "Not checked yet."}
        {failing.length > 0 && ` ${failing.length} could not be read last time. Their jobs stay listed until a board answers again.`}
      </p>
      <div className="mt-4">
        <RefreshButton />
      </div>

      <section className="mt-8">
        <h2 className="heading border-b-2 border-ink pb-2">Add a company</h2>
        <div className="mt-4">
          <AddSource types={COMPANY_TYPES} examples={["job-boards.greenhouse.io/name", "jobs.lever.co/name", "jobs.ashbyhq.com/name", "jobs.smartrecruiters.com/name", "apply.workable.com/name", "name.keka.com/careers", "name.zohorecruit.in/jobs/Careers"]} />
        </div>
      </section>

      {runs.length > 0 && (
        <section className="mt-8">
          <h2 className="heading border-b-2 border-ink pb-2">Last 7 days</h2>
          <table className="w-full text-left tabular-nums">
            <thead className="text-mute">
              <tr>
                {["Day", "Checks", "Failed", "New jobs", "Closed"].map((h) => (
                  <th key={h} className="py-2 pr-3 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {runs.map((r) => (
                <tr key={r.day}>
                  <th className="py-2 pr-3 font-medium">{shortDate(r.day)}</th>
                  <td>{r.runs}</td>
                  <td>{r.failed}</td>
                  <td>{r.added}</td>
                  <td>{r.expired}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="mt-8">
        <h2 className="heading border-b-2 border-ink pb-2">All boards</h2>
        <ul className="divide-y divide-line">
          {list
            .toSorted((a, b) => b.failures - a.failures || b.open - a.open)
            .map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 py-1.5">
                <div className="min-w-0">
                  <p className={s.enabled ? "font-medium" : "text-mute"}>{s.company}</p>
                  <p className="text-mute">
                    {isProvider(s.provider) ? PROVIDERS[s.provider].label : s.provider},{" "}
                    {s.open > 0 && !creditFor(s.provider) ? (
                      <Link href={`/jobs?${new URLSearchParams({ company: s.company, source: "companies", fit: "all" })}`} className="link">
                        {s.open} fitting {s.open === 1 ? "job" : "jobs"}
                      </Link>
                    ) : (
                      `${s.open} fitting jobs`
                    )}
                    {!s.enabled && ", paused"}
                    {s.lastError && <span className="text-bad">, last error: {s.lastError}</span>}
                  </p>
                </div>
                <SourceToggle id={s.id} enabled={s.enabled} company={s.company} />
              </li>
            ))}
        </ul>
      </section>
    </>
  );
}
