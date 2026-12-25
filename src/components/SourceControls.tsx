"use client";

import { useState, useTransition } from "react";
import { addSource, refreshSources, toggleSource } from "@/app/actions";
import { useKeptForm } from "./useKeptForm";

export function RefreshButton() {
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <button type="button" disabled={pending} onClick={() => start(async () => setNote(await refreshSources()))} className="btn btn-main">
        {pending ? "Checking all boards, about a minute" : "Check all boards now"}
      </button>
      <p role="status" className="mt-2 min-h-6">
        {note}
      </p>
    </div>
  );
}

export function AddSource({ types, examples }: { types: readonly string[]; examples: string[] }) {
  const { note, pending, onSubmit } = useKeptForm(addSource);
  return (
    <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
      <p className="text-mute sm:col-span-4">
        Paste the link to a company&apos;s job board. These kinds work: {examples.join(", ")}.
      </p>
      <label>
        Job board link
        <input name="link" type="url" required className="field" />
      </label>
      <label>
        Company
        <input name="company" required maxLength={100} className="field" />
      </label>
      <label>
        Kind
        <select name="type" className="field">
          <option value="">Not sure</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <button disabled={pending} className="btn">
        {pending ? "Checking" : "Add company"}
      </button>
      <p role="status" className="sm:col-span-4">
        {note}
      </p>
    </form>
  );
}

export function SourceToggle({ id, enabled, company }: { id: number; enabled: boolean; company: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`${enabled ? "Pause" : "Resume"} ${company}`}
      onClick={() => start(() => toggleSource(id, !enabled))}
      className="link min-h-11 cursor-pointer"
    >
      {enabled ? "Pause" : "Resume"}
    </button>
  );
}
