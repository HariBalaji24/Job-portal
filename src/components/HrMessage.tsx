"use client";

import { useState } from "react";
import { hrMessages, NOTE_LIMIT, type hrFacts } from "@/lib/hr";
import { CopyText } from "./CopyText";

/** Messages to a recruiter. You send them yourself, because LinkedIn forbids programs that do. */
export function HrMessage({ facts }: { facts: ReturnType<typeof hrFacts> }) {
  const [name, setName] = useState("");
  const { note, message, mail } = hrMessages(facts, name);
  return (
    <div className="mt-3 grid gap-5">
      <label>
        Their first name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" className="field" />
      </label>
      <a href={`https://www.linkedin.com/search/results/people/?${new URLSearchParams({ keywords: `${facts.company} recruiter` })}`} target="_blank" rel="noopener" className="btn justify-self-start">
        Find a recruiter on LinkedIn
      </a>
      <CopyText key={`note ${name}`} label={`Note with your invitation, ${note.length} of ${NOTE_LIMIT} characters`} text={note} button="Copy the note" />
      <CopyText key={`message ${name}`} label="Message after they accept" text={message} button="Copy the message" />
      {mail && (
        <div>
          <a href={mail} className="btn">
            Write the email
          </a>
          <p className="mt-2 text-mute">The posting asks for resumes at {facts.to}. This opens your mail app with the text filled in. Attach your PDF before you send it.</p>
        </div>
      )}
    </div>
  );
}
