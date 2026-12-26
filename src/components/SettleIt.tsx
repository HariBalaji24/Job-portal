"use client";

import { useTransition } from "react";
import { answerJob } from "@/app/actions";
import type { Answer } from "@/lib/match";
import { CopyText } from "./CopyText";

/** For a job whose posting does not settle whether you can apply: a question to send, and a place for the answer. */
export function SettleIt({ jobId, answer, question }: { jobId: number; answer: Answer | null; question: string }) {
  const [pending, start] = useTransition();
  const say = (value: Answer | null) => start(() => answerJob(jobId, value));

  if (answer) {
    return (
      <button type="button" disabled={pending} onClick={() => say(null)} className="btn mt-3">
        Remove my answer
      </button>
    );
  }
  return (
    <details className="mt-3">
      <summary className="min-h-11 cursor-pointer py-2 font-medium">Ask the company, then settle it</summary>
      <CopyText label="Send this to the company, for example to its recruiter on LinkedIn." text={question} button="Copy the question" />
      <p className="mt-3">What did you find out?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => say("yes")} className="btn">
          I can apply
        </button>
        <button type="button" disabled={pending} onClick={() => say("no")} className="btn">
          I cannot apply
        </button>
      </div>
    </details>
  );
}
