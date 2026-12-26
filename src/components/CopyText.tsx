"use client";

import { useState } from "react";

/** A text to send somewhere else, with a button that copies it. */
export function CopyText({ label, text, button }: { label: string; text: string; button: string }) {
  const [note, setNote] = useState("");
  return (
    <div>
      <label className="grid gap-1">
        <span className="text-mute">{label}</span>
        <textarea readOnly rows={text.split("\n").length + 2} value={text} className="field field-sizing-content" />
      </label>
      <button
        type="button"
        className="btn mt-2"
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setNote("Copied."),
            () => setNote("This browser would not copy it. Hold your finger on the text to select it."),
          )
        }
      >
        {button}
      </button>
      <p role="status">{note}</p>
    </div>
  );
}
