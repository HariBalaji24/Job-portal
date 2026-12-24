"use client";

import { useMemo, useState } from "react";
import { ALL_SKILLS } from "@/lib/classify";
import { useSkills, useTracked } from "@/lib/store";
import { CATEGORIES, type Category, type Job, type JobFeed } from "@/lib/types";
import { JobRow } from "./JobRow";
import { Radar } from "./Radar";

const PAGE = 25;
const field = "min-h-11 w-full rounded-md border border-line bg-paper px-3";

export function RadarFeed({ feed }: { feed: JobFeed }) {
  const { jobs, fetchedAt, sample } = feed;
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"" | "internship" | "job">("");
  const [years, setYears] = useState(3);
  const [city, setCity] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [sort, setSort] = useState<"new" | "match">("new");
  const [limit, setLimit] = useState(PAGE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [skills, setSkills] = useSkills();
  const [tracked, setTracked] = useTracked();

  const cities = useMemo(() => [...new Set(jobs.flatMap((j) => j.cities))].sort(), [jobs]);

  // The radar keeps every category visible; the list narrows to the chosen one.
  const onRadar = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return jobs.filter((j) => {
      const text = `${j.title} ${j.company} ${j.skills.join(" ")}`.toLowerCase();
      return (
        words.every((w) => text.includes(w)) &&
        (kind === "" || (kind === "internship") === j.internship) &&
        j.minYears <= years &&
        (city === "" || (city === "remote" ? j.remote : j.cities.includes(city)))
      );
    });
  }, [jobs, query, kind, years, city]);

  const listed = useMemo(() => {
    const list = category ? onRadar.filter((j) => j.category === category) : onRadar;
    if (sort === "new" || skills.length === 0) return list;
    const score = (j: Job) =>
      j.skills.length ? j.skills.filter((s) => skills.includes(s)).length / j.skills.length : 0;
    return [...list].sort((a, b) => score(b) - score(a));
  }, [onRadar, category, sort, skills]);

  const selected = onRadar.find((j) => j.id === selectedId);
  const filtered = Boolean(query || kind || years !== 3 || city || category);

  function reset() {
    setQuery("");
    setKind("");
    setYears(3);
    setCity("");
    setCategory("");
  }

  function toggleSave(job: Job) {
    const next = { ...tracked };
    if (next[job.id]) delete next[job.id];
    else next[job.id] = { job, status: "Saved", at: new Date().toISOString() };
    setTracked(next);
  }

  const row = (job: Job) => (
    <JobRow job={job} now={fetchedAt} mySkills={skills} saved={job.id in tracked} onToggleSave={toggleSave} />
  );

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16">
      {sample && (
        <p role="status" className="mb-4 rounded-md bg-mango px-4 py-3 font-medium">
          These are sample listings, not real jobs. No job board could be reached.
        </p>
      )}
      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section className="lg:sticky lg:top-4">
          <h1 className="text-4xl leading-[1.05] font-bold text-balance [font-stretch:80%] sm:text-5xl">
            Jobs and internships for your first three years
          </h1>
          <p className="mt-3 max-w-prose text-mute">
            Each mark is an opening in India. Closer to the centre means posted more recently.
          </p>
          <Radar
            jobs={onRadar}
            fetchedAt={fetchedAt}
            selectedId={selectedId}
            category={category}
            onSelect={(j) => setSelectedId(j.id)}
            onCategory={setCategory}
          />
          <p className="flex justify-center gap-6 text-mute">
            <span className="flex items-center gap-2">
              <span className="size-3 rounded-full bg-mango ring-1 ring-ink" /> Internship
            </span>
            <span className="flex items-center gap-2">
              <span className="size-3 bg-ice ring-1 ring-ink" /> Job
            </span>
          </p>
          <div aria-live="polite">
            {selected && <div className="mt-4 rounded-md bg-paper px-4">{row(selected)}</div>}
          </div>
        </section>

        <section aria-label="Openings">
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2">
              Search
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Role, company or skill"
                className={field}
              />
            </label>
            <label>
              Type
              <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={field}>
                <option value="">Jobs and internships</option>
                <option value="internship">Internships</option>
                <option value="job">Jobs</option>
              </select>
            </label>
            <label>
              Your experience
              <select value={years} onChange={(e) => setYears(Number(e.target.value))} className={field}>
                <option value={0}>None yet</option>
                <option value={1}>1 year</option>
                <option value={2}>2 years</option>
                <option value={3}>3 years</option>
              </select>
            </label>
            <label>
              Location
              <select value={city} onChange={(e) => setCity(e.target.value)} className={field}>
                <option value="">All of India</option>
                <option value="remote">Remote</option>
                {cities.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Field
              <select value={category} onChange={(e) => setCategory(e.target.value as Category | "")} className={field}>
                <option value="">All fields</option>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>

          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-2 font-medium">
              {skills.length ? `Your skills (${skills.length})` : "Add your skills to see how well you match"}
            </summary>
            <div className="flex flex-wrap gap-2 pb-2">
              {ALL_SKILLS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={skills.includes(s)}
                  onClick={() => setSkills(skills.includes(s) ? skills.filter((x) => x !== s) : [...skills, s])}
                  className="min-h-10 cursor-pointer rounded-md border border-line bg-paper px-3 hover:border-deep aria-pressed:border-deep aria-pressed:bg-deep aria-pressed:text-white"
                >
                  {s}
                </button>
              ))}
            </div>
          </details>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink pb-2">
            <h2 className="text-2xl font-bold [font-stretch:85%]" aria-live="polite">
              {listed.length} {listed.length === 1 ? "opening" : "openings"}
            </h2>
            <div className="flex gap-4">
              {filtered && (
                <button type="button" onClick={reset} className="min-h-11 cursor-pointer font-medium underline">
                  Clear filters
                </button>
              )}
              {skills.length > 0 && (
                <select
                  aria-label="Sort openings"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="min-h-11 rounded-md border border-line bg-paper px-3"
                >
                  <option value="new">Newest first</option>
                  <option value="match">Best skill match first</option>
                </select>
              )}
            </div>
          </div>

          {listed.length === 0 ? (
            <p className="py-8">
              {jobs.length === 0
                ? "No openings for 0 to 3 years right now. The radar rescans every 30 minutes."
                : "No openings match these filters. Try another location or clear the filters."}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {listed.slice(0, limit).map((job) => (
                <li key={job.id}>{row(job)}</li>
              ))}
            </ul>
          )}
          {listed.length > limit && (
            <button
              type="button"
              onClick={() => setLimit(limit + PAGE)}
              className="min-h-11 w-full cursor-pointer rounded-md border border-deep font-medium hover:bg-paper"
            >
              Show more openings
            </button>
          )}
        </section>
      </div>
    </main>
  );
}
