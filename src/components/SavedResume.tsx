"use client";

import { useSyncExternalStore } from "react";

const KEY = "saved-resume";
const subscribe = (update: () => void) => {
  addEventListener("storage", update);
  return () => removeEventListener("storage", update);
};
const useSaved = () => useSyncExternalStore(subscribe, () => localStorage.getItem(KEY), () => null);

/** Says if the PDF on this phone or laptop is still good to send. Each device keeps its own file. */
export function SavedResume({ version }: { version: string }) {
  const saved = useSaved();
  if (saved === version) return <span className="font-medium text-good">Send the resume you already saved on this device.</span>;
  if (saved) return <span>Your resume changed after you saved it on this device. Save it once more, then use that file for every job.</span>;
  return <span>Your usual resume fits this job. Save it once and use that file for every job.</span>;
}

export function SaveResume({ version }: { version: string }) {
  const saved = useSaved();
  function save() {
    localStorage.setItem(KEY, version);
    dispatchEvent(new Event("storage"));
    window.print();
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      <button type="button" onClick={save} className={saved === version ? "btn" : "btn btn-main"}>
        {saved === version ? "Save it again" : "Save as PDF"}
      </button>
      <p role="status" className={saved === version ? "text-good" : "text-mute"}>
        {saved === version
          ? "This device has the latest one. Send that file to every job."
          : saved
            ? "Your resume changed after you last saved it here."
            : "Choose “Save as PDF” in the window that opens."}
      </p>
    </div>
  );
}
