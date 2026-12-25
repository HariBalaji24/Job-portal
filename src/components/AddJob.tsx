"use client";

import { useActionState } from "react";
import { addJob, importJobs } from "@/app/actions";

/** For jobs from places the app does not read, such as LinkedIn or a college group. */
export function AddJob({ open }: { open: boolean }) {
  const [note, add, adding] = useActionState(addJob, null);
  const [fileNote, upload, uploading] = useActionState(importJobs, null);
  return (
    <details open={open} className="rounded-md bg-paper px-4 py-2">
      <summary className="min-h-11 cursor-pointer py-2 font-medium">Add a job you found elsewhere</summary>
      <form action={add} className="grid gap-3 pb-4 sm:grid-cols-2">
        <label>
          Job title
          <input name="title" required maxLength={200} className="field" />
        </label>
        <label>
          Company
          <input name="company" required maxLength={100} className="field" />
        </label>
        <label className="sm:col-span-2">
          Link
          <input name="link" type="url" required pattern="https?://.+" placeholder="https://" className="field" />
        </label>
        <label>
          Location
          <input name="location" maxLength={200} placeholder="Chennai, or Remote" className="field" />
        </label>
        <label>
          Last date to apply
          <input name="deadline" type="date" className="field" />
        </label>
        <label className="sm:col-span-2">
          Job description
          <textarea name="description" rows={5} placeholder="Paste it here to get a match score, an eligibility check and a tailored resume" className="field" />
        </label>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <button disabled={adding} className="btn btn-main">
            {adding ? "Adding" : "Add and save"}
          </button>
          <p role="status">{note}</p>
        </div>
      </form>
      <form action={upload} className="border-t border-line py-4">
        <label>
          Or add many from a CSV file
          <input type="file" name="file" accept=".csv,text/csv" required aria-describedby="csv-help" className="field max-w-md" />
        </label>
        <p id="csv-help" className="mt-1 text-mute">
          The first row names the columns: title, company, link. You can also use location, description and deadline (2027-01-31).
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button disabled={uploading} className="btn">
            {uploading ? "Adding" : "Add from file"}
          </button>
          <p role="status">{fileNote}</p>
        </div>
      </form>
    </details>
  );
}
