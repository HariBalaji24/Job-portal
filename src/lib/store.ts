"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Job } from "./types.ts";

export type Status = "Saved" | "Applied" | "Interview" | "Offer" | "Rejected";
export const STATUSES: Status[] = ["Saved", "Applied", "Interview", "Offer", "Rejected"];
export type Tracked = Record<string, { job: Job; status: Status; at: string }>;

const EVENT = "job-radar-store";

/** localStorage-backed state, shared between components and tabs. */
function useStored<T>(key: string, empty: T): [T, (next: T) => void] {
  const raw = useSyncExternalStore(
    (notify) => {
      window.addEventListener("storage", notify);
      window.addEventListener(EVENT, notify);
      return () => {
        window.removeEventListener("storage", notify);
        window.removeEventListener(EVENT, notify);
      };
    },
    () => localStorage.getItem(key),
    () => null,
  );
  const set = useCallback(
    (next: T) => {
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  let value = empty;
  if (raw) {
    try {
      value = JSON.parse(raw) as T;
    } catch {
      // Unreadable data is treated as empty and replaced on the next save.
    }
  }
  return [value, set];
}

const NO_TRACKED: Tracked = {};
const NO_SKILLS: string[] = [];
export const useTracked = () => useStored<Tracked>("job-radar:tracked", NO_TRACKED);
export const useSkills = () => useStored<string[]>("job-radar:skills", NO_SKILLS);
