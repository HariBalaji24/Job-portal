"use client";

import { useEffect } from "react";

/** Sets up the page that public/sw.js shows when there is no internet. */
export function OfflinePage() {
  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
