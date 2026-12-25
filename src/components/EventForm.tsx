"use client";

import { useTransition } from "react";
import { addEvent, removeEvent } from "@/app/actions";
import { useKeptForm } from "./useKeptForm";

export function EventForm({ day }: { day: string }) {
  const { note, pending, onSubmit } = useKeptForm(addEvent);
  return (
    <form onSubmit={onSubmit} className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_2fr_auto] sm:items-end">
      <label>
        Date
        <input type="date" name="day" required defaultValue={day} className="field" />
      </label>
      <label>
        What happens
        <input name="title" required maxLength={200} placeholder="Hiring test, walk-in, last date" className="field" />
      </label>
      <label>
        Link, if any
        <input type="url" name="link" pattern="https?://.+" placeholder="https://" className="field" />
      </label>
      <button disabled={pending} className="btn">
        {pending ? "Adding" : "Add date"}
      </button>
      <p role="status" className="sm:col-span-4">
        {note}
      </p>
    </form>
  );
}

export function RemoveEvent({ id, title }: { id: number; title: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Remove ${title}`}
      onClick={() => start(() => removeEvent(id))}
      className="link min-h-11 cursor-pointer text-mute md:min-h-8"
    >
      Remove
    </button>
  );
}
