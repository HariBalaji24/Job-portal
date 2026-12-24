"use client";

import Link from "next/link";
import { placeLabel } from "@/lib/format";
import { STATUSES, useTracked, type Status } from "@/lib/store";

export function Tracker() {
  const [tracked, setTracked] = useTracked();
  const entries = Object.values(tracked).sort((a, b) => b.at.localeCompare(a.at));

  function remove(id: string) {
    const next = { ...tracked };
    delete next[id];
    setTracked(next);
  }

  return (
    <main className="mx-auto max-w-4xl px-4 pb-16">
      <h1 className="text-4xl font-bold [font-stretch:80%]">My jobs</h1>
      <p className="mt-2 text-mute">Saved in this browser only. Clearing your browser data removes them.</p>
      {entries.length === 0 ? (
        <p className="mt-8">
          Nothing saved yet. Save an opening on the{" "}
          <Link href="/" className="font-medium underline">
            radar
          </Link>{" "}
          to track your application here.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-line border-t-2 border-ink">
          {entries.map(({ job, status }) => (
            <li key={job.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="text-xl leading-tight font-semibold">
                  {job.url ? (
                    <a href={job.url} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                      {job.title}
                    </a>
                  ) : (
                    job.title
                  )}
                </h2>
                <p className="mt-1 text-mute">
                  {job.company}, {placeLabel(job)}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <select
                  aria-label={`Status of ${job.title} at ${job.company}`}
                  value={status}
                  onChange={(e) =>
                    setTracked({ ...tracked, [job.id]: { ...tracked[job.id], status: e.target.value as Status } })
                  }
                  className="min-h-11 rounded-md border border-line bg-paper px-3"
                >
                  {STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => remove(job.id)}
                  aria-label={`Remove ${job.title} at ${job.company}`}
                  className="min-h-11 cursor-pointer font-medium underline"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
