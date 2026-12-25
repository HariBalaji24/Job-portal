"use client";

import { useState, useSyncExternalStore } from "react";
import { canInstall, install, subscribe } from "./install";

const asApp = () => matchMedia("(display-mode: standalone)").matches;
const never = () => () => {};

/** Installs CareerRadar with one tap where the browser allows it, and otherwise says how. */
export function InstallApp() {
  const installed = useSyncExternalStore(never, asApp, () => false);
  const offered = useSyncExternalStore(subscribe, canInstall, () => false);
  const [note, setNote] = useState("");

  if (installed) return <p className="mt-1">CareerRadar is installed, and you have it open as an app.</p>;
  return (
    <>
      {offered && (
        <button type="button" className="btn btn-main mt-3" onClick={async () => setNote((await install()) ? "Installed. Open CareerRadar from your home screen." : "Not installed.")}>
          Install CareerRadar
        </button>
      )}
      <p role="status">{note}</p>
      <p className="mt-1 max-w-prose text-mute">
        Android: open the Chrome menu, then tap Add to home screen or Install app. iPhone: open this site in Safari, tap Share, then Add to Home Screen.
      </p>
    </>
  );
}
