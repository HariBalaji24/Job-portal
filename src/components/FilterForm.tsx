"use client";

import Form from "next/form";
import { useRef } from "react";
import type { Filters } from "@/lib/filters";

type Options = readonly (string | readonly [value: string, label: string])[];

function Select({ name, label, value, any, options }: { name: string; label: string; value: string; any: string; options: Options }) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value} className="field">
        <option value="">{any}</option>
        {options.map((o) => {
          const [v, text] = typeof o === "string" ? [o, o] : o;
          return (
            <option key={v} value={v}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );
}

/** Every filter lives in the URL, so a filtered page can be bookmarked. */
export function FilterForm({ filters: f, options }: { filters: Filters; options: Record<"roles" | "cities" | "skills" | "types" | "employment" | "modes" | "companies" | "batches" | "branches", readonly string[]> }) {
  const form = useRef<HTMLFormElement>(null);
  const more = [f.fit, f.years, f.employment, f.mode, f.skill, f.type, f.company, f.batch, f.branch, f.salary, f.closing, f.source, f.posted].filter(Boolean).length;
  return (
    <Form ref={form} action="/jobs" scroll={false} onChange={(e) => (e.target as HTMLElement).tagName === "SELECT" && form.current?.requestSubmit()}>
      <input type="hidden" name="view" value={f.view} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <label className="col-span-2 md:col-span-1">
          Search
          <input type="search" name="q" defaultValue={f.q} placeholder="Role, company or any word in the posting" className="field" />
        </label>
        <Select name="role" label="Role" value={f.role} any="All roles" options={options.roles} />
        <Select name="city" label="City" value={f.city} any="All cities" options={options.cities} />
        <Select name="sort" label="Order" value={f.sort} any="Best match first" options={[["resume", "Closest to your resume"], ["new", "Newest first"]]} />
      </div>
      <details open={more > 0} className="mt-2">
        <summary className="min-h-11 cursor-pointer py-2 font-medium">More filters{more > 0 && ` (${more} on)`}</summary>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Select name="fit" label="Eligibility" value={f.fit} any="All you could try" options={[["eligible", "Eligible, with proof"], ["unknown", "Unknown"], ["all", "Not eligible too"]]} />
          <Select name="years" label="Experience asked" value={f.years} any="Any" options={[["0", "None"], ["1", "Up to 1 year"], ["2", "Up to 2 years"], ["3", "Up to 3 years"]]} />
          <Select name="employment" label="Type" value={f.employment} any="Any" options={options.employment} />
          <Select name="mode" label="Work mode" value={f.mode} any="Any" options={options.modes} />
          <Select name="skill" label="Skill" value={f.skill} any="Any" options={options.skills} />
          <Select name="company" label="Company" value={f.company} any="Any" options={options.companies} />
          <Select name="type" label="Company kind" value={f.type} any="Any" options={options.types} />
          <Select name="batch" label="Batch named" value={f.batch} any="Any" options={options.batches} />
          <Select name="branch" label="Branch named" value={f.branch} any="Any" options={options.branches} />
          <Select name="salary" label="Salary" value={f.salary} any="Any" options={[["stated", "Only if stated"]]} />
          <Select name="closing" label="Last date" value={f.closing} any="Any" options={[["soon", "Within 7 days"], ["later", "After 7 days"], ["unknown", "Not given"]]} />
          <Select name="source" label="Found on" value={f.source} any="Anywhere" options={[["companies", "Company career sites"], ["feeds", "Job feeds"], ["me", "Added by you"]]} />
          <Select name="posted" label="Posted" value={f.posted} any="Any time" options={[["1", "Last 24 hours"], ["3", "Last 3 days"], ["7", "Last 7 days"], ["30", "Last 30 days"]]} />
        </div>
      </details>
    </Form>
  );
}
