"use client";

import { useActionState } from "react";
import { saveProfile } from "@/app/actions";
import type { Profile } from "@/lib/types";

function Choices({ legend, name, options, chosen }: { legend: string; name: string; options: readonly string[]; chosen: readonly string[] }) {
  return (
    <fieldset>
      <legend className="heading">{legend}</legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o}
            className="flex min-h-10 cursor-pointer items-center rounded-md border border-line bg-paper px-3 has-checked:border-deep has-checked:bg-deep has-checked:text-on-deep has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-deep"
          >
            <input type="checkbox" name={name} value={o} defaultChecked={chosen.includes(o)} className="sr-only" />
            {o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const RESUME_HINT = `# Your name
City | email | links

## Skills
- **Languages:** C++, Python

## Projects
### Project name | 2026
- What you built and what it achieved

## Experience
### Role, company | dates
- What you did`;

type Props = { me: Profile; branches: readonly string[]; skills: readonly string[]; roles: readonly string[]; cities: readonly string[] };

export function ProfileForm({ me, branches, skills, roles, cities }: Props) {
  const [note, action, pending] = useActionState(saveProfile, null);
  const number = (name: keyof Profile, label: string, max: number, step = 1, min = 0) => (
    <label>
      {label}
      <input type="number" name={name} step={step} min={min} max={max} defaultValue={(me[name] as number | null) ?? ""} className="field" />
    </label>
  );
  return (
    // Remounts after a save, so the fields show what was stored.
    <form action={action} key={JSON.stringify(me)} className="mt-6 grid gap-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="col-span-2">
          Name
          <input name="name" defaultValue={me.name} autoComplete="name" className="field" />
        </label>
        <label>
          Branch
          <select name="branch" defaultValue={me.branch} className="field">
            <option value="">Not set</option>
            {branches.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
        {number("gradYear", "Graduation year", 2100, 1, 2000)}
        {number("cgpa", "CGPA out of 10", 10, 0.01)}
        {number("activeBacklogs", "Active backlogs", 99)}
        {number("years", "Years of experience", 50, 0.5)}
        {number("stretchYears", "Also show jobs asking up to (years)", 50)}
        {number("alertScore", "Alert me from this match score", 100)}
      </div>
      <Choices legend="Roles you want" name="roles" options={roles} chosen={me.roles} />
      <Choices legend="Skills you have" name="skills" options={skills} chosen={me.skills} />
      <div>
        <Choices legend="Cities you prefer" name="cities" options={cities} chosen={me.cities} />
        <label className="mt-3 flex min-h-11 items-center gap-3">
          <input type="checkbox" name="openToRemote" defaultChecked={me.openToRemote} className="size-5 accent-deep" />
          Remote work suits me too
        </label>
      </div>
      <label>
        <span className="heading">Your resume</span>
        <span className="mt-1 block text-mute">
          Start sections with ##, projects and jobs with ###, and points with a dash. Tailoring uses these to reorder it.
        </span>
        <textarea name="resume" rows={20} defaultValue={me.resume} placeholder={RESUME_HINT} className="field leading-snug" />
      </label>
      <label>
        <span className="heading">Results you can prove</span>
        <span className="mt-1 block text-mute">
          One sentence per line, with a number. Start with the project’s name. Messages to HR quote up to three, and short notes use the part before the first comma.
        </span>
        <textarea name="results" rows={6} maxLength={2000} defaultValue={me.results} placeholder="Shop loads in 1.2 seconds, down from 4, measured on a cheap phone." className="field leading-snug" />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn btn-main">
          {pending ? "Saving" : "Save profile"}
        </button>
        <p role="status" className="text-good">
          {note}
        </p>
      </div>
    </form>
  );
}
