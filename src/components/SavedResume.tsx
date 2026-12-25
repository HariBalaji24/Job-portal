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
  if (saved === version) return <span className="font-medium text-good">Send the resume you already downloaded on this device.</span>;
  if (saved) return <span>Your resume changed after you downloaded it on this device. Download it once more, then use that file.</span>;
  return <span>A version for this job would put your projects in the same order, so your usual resume is the one to send.</span>;
}

export function SaveResume({ version }: { version: string }) {
  const saved = useSaved();
  function remember() {
    localStorage.setItem(KEY, version);
    dispatchEvent(new Event("storage"));
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      <a href="/resume/pdf" download onClick={remember} className={saved === version ? "btn" : "btn btn-main"}>
        {saved === version ? "Download it again" : "Download PDF"}
      </a>
      <p role="status" className={saved === version ? "text-good" : "text-mute"}>
        {saved === version ? "This device has the latest one." : saved ? "Your resume changed after you last downloaded it here." : "Works on a phone too."}
      </p>
    </div>
  );
}
