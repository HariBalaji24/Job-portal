"use client";

import { useState, useTransition, type ReactNode } from "react";
import { saveResume } from "@/app/actions";
import { claudePrompt, coverage } from "@/lib/tailor";

type Job = { id: number; title: string; companyName: string; description: string; skills: string[]; preferredSkills: string[] };

const inline = (text: string): ReactNode[] =>
  text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

/** Draws the small set of Markdown that the resume uses. */
export function Preview({ markdown }: { markdown: string }) {
  return (
    <div className="bg-white p-6 text-[0.9375rem] leading-snug text-black sm:p-8 print:p-0 print:text-[9.5pt] print:leading-[1.3]">
      {markdown.split("\n").map((line, i) => {
        if (line.startsWith("### ")) {
          const [name, ...rest] = line.slice(4).split(" | ");
          return (
            <h3 key={i} className="mt-2 flex justify-between gap-4 break-after-avoid font-semibold">
              <span>{inline(name)}</span>
              <span className="font-normal">{rest.join(", ")}</span>
            </h3>
          );
        }
        if (line.startsWith("## ")) return <h2 key={i} className="mt-3 break-after-avoid border-b border-black text-lg font-bold">{inline(line.slice(3))}</h2>;
        if (line.startsWith("# ")) return <h1 key={i} className="text-2xl font-bold">{inline(line.slice(2))}</h1>;
        const bullet = line.match(/^\s*[-*•]\s+(.*)/);
        if (bullet) return <p key={i} className="mt-0.5 ml-4 -indent-3">• {inline(bullet[1])}</p>;
        return line.trim() ? <p key={i}>{inline(line)}</p> : null;
      })}
    </div>
  );
}

type Props = { job: Job; base: string; suggested: string; saved: string | null; mySkills: string[] };

export function ResumeEditor({ job, base, suggested, saved, mySkills }: Props) {
  const [text, setText] = useState(saved ?? suggested);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const cover = coverage(text, job, mySkills);
  const total = cover.named.length + cover.addable.length + cover.gaps.length;

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(claudePrompt(base, job));
      setNote("Copied. Paste it into Claude, then paste the resume it returns into the editor here.");
    } catch {
      setNote("Your browser blocked copying. Allow clipboard access for this site and try again.");
    }
  }

  return (
    <div className="mt-6 grid items-start gap-8 xl:grid-cols-2 print:mt-0 print:block">
      <section className="print:hidden">
        <h2 className="heading">
          {total ? `Names ${cover.named.length} of ${total} skills in the posting` : "The posting names no skills to compare"}
        </h2>
        {cover.addable.length > 0 && (
          <p className="mt-2">
            <span className="font-medium">You have these, so add them:</span> {cover.addable.join(", ")}
          </p>
        )}
        {cover.gaps.length > 0 && (
          <p className="mt-2 text-mute">
            <span className="font-medium">Not in your profile, so leave them out unless you know them:</span> {cover.gaps.join(", ")}
          </p>
        )}
        <label className="mt-4 block">
          Resume for this job
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={24} spellCheck className="field text-[0.9375rem] leading-snug" />
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => { await saveResume(job.id, text); setNote("Saved with this job."); })}
            className="btn btn-main"
          >
            {pending ? "Saving" : "Save for this job"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => {
              // Saved first, so the job keeps exactly what you send.
              await saveResume(job.id, text);
              setNote("Saved with this job. The PDF is downloading.");
              Object.assign(document.createElement("a"), { href: `/jobs/${job.id}/resume/pdf`, download: "" }).click();
            })}
            className="btn"
          >
            Download PDF
          </button>
          <button type="button" onClick={copyPrompt} className="btn">
            Copy prompt for Claude
          </button>
          <button type="button" onClick={() => { setText(suggested); setNote("Back to the automatic version. Not saved yet."); }} className="btn">
            Start over
          </button>
        </div>
        <p role="status" className="mt-2 min-h-6 text-good">
          {note}
        </p>
      </section>
      <section aria-label="Preview" className="overflow-hidden rounded-md border border-line print:rounded-none print:border-0">
        <Preview markdown={text} />
      </section>
    </div>
  );
}
