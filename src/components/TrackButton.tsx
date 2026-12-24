"use client";

import { useTransition } from "react";
import { setStatus, untrack } from "@/app/actions";
import type { Status } from "@/lib/types";

/** Saves a job, or removes it while it is only saved. */
export function TrackButton({ jobId, status, name }: { jobId: number; status: Status | null; name: string }) {
  const [pending, start] = useTransition();
  if (status && status !== "Saved") return <span className="flex min-h-11 items-center font-medium text-good">{status}</span>;
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={status === "Saved"}
      aria-label={`${status ? "Unsave" : "Save"} ${name}`}
      onClick={() => start(() => (status ? untrack(jobId) : setStatus(jobId, "Saved")))}
      className="btn aria-pressed:bg-ice aria-pressed:text-[#16204a]"
    >
      {status ? "Saved" : "Save"}
    </button>
  );
}
