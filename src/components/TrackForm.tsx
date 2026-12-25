"use client";

import { useTransition } from "react";
import { saveApplication, setStatus, untrack } from "@/app/actions";
import { STATUSES, type Status } from "@/lib/types";

type Application = { status: Status; appliedOn: string | null; nextStep: string; nextStepOn: string | null; notes: string };

export function TrackForm({ jobId, application: a, byHand }: { jobId: number; application: Application | null; byHand: boolean }) {
  const [pending, start] = useTransition();
  if (!a) {
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => start(() => setStatus(jobId, "Saved"))} className="btn">
          Save for later
        </button>
        <button type="button" disabled={pending} onClick={() => start(() => setStatus(jobId, "Applied"))} className="btn">
          I have applied
        </button>
      </div>
    );
  }
  return (
    <form action={(form) => start(() => saveApplication(jobId, form))} key={JSON.stringify(a)} className="grid grid-cols-2 gap-3">
      <label>
        Status
        <select name="status" defaultValue={a.status} className="field">
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Applied on
        <input type="date" name="appliedOn" defaultValue={a.appliedOn ?? ""} className="field" />
      </label>
      <label>
        Next step
        <input name="nextStep" defaultValue={a.nextStep} placeholder="Online test, interview, follow-up" className="field" />
      </label>
      <label>
        Next step on
        <input type="date" name="nextStepOn" defaultValue={a.nextStepOn ?? ""} className="field" />
      </label>
      <label className="col-span-2">
        Notes
        <textarea name="notes" rows={3} defaultValue={a.notes} className="field" />
      </label>
      <div className="col-span-2 flex flex-wrap gap-2">
        <button disabled={pending} className="btn btn-main">
          {pending ? "Saving" : "Save changes"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => confirm(`Stop tracking this job? Its notes, history and tailored resume will be deleted.${byHand ? " You added this job yourself, so the job goes too." : ""}`) && start(() => untrack(jobId))}
          className="btn"
        >
          Stop tracking
        </button>
      </div>
    </form>
  );
}
