"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { alertsOff, alertsOn, testAlert } from "@/app/actions";

type Support = "checking" | "yes" | "install" | "no";

const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const ARRIVED = "It arrived. Alerts work on this device.";
const BLOCKED = "This browser blocks alerts from CareerRadar. Allow notifications for this site in the browser's settings, then try again.";

/** Turns alerts on or off for the browser it runs in. */
export function AlertSwitch({ publicKey, endpoints }: { publicKey: string; endpoints: string[] }) {
  const [support, setSupport] = useState<Support>("checking");
  const [endpoint, setEndpoint] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const shown = useRef(false);
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The server may have dropped this device, so both sides have to know it.
  const on = endpoints.includes(endpoint);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        // An iPhone allows alerts only for a site on the home screen.
        return setSupport(/iPad|iPhone|iPod/.test(navigator.userAgent) ? "install" : "no");
      }
      const worker = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      setEndpoint((await worker.pushManager.getSubscription())?.endpoint ?? "");
      setSupport("yes");
      if (Notification.permission === "denied") setNote(BLOCKED);
    })().catch(() => setSupport("no"));
  }, []);

  // The service worker says so when it has shown an alert.
  useEffect(() => {
    const arrived = (event: MessageEvent) => {
      if (event.data !== "alert-shown") return;
      shown.current = true;
      clearTimeout(waiting.current);
      setNote(ARRIVED);
    };
    navigator.serviceWorker?.addEventListener("message", arrived);
    return () => {
      clearTimeout(waiting.current);
      navigator.serviceWorker?.removeEventListener("message", arrived);
    };
  }, []);

  function report(sent: boolean) {
    clearTimeout(waiting.current);
    // A fast alert gets here before the server's answer does.
    if (shown.current) return setNote(ARRIVED);
    if (!sent) return setNote("The alert could not be sent. Turn alerts off and on again.");
    setNote("Sent. Waiting for it to arrive. Keep this page open.");
    waiting.current = setTimeout(
      () => setNote("It has not arrived after a minute. In the phone's settings, allow notifications for this browser and let it run in the background, then test again."),
      60_000,
    );
  }

  async function turnOn() {
    shown.current = false;
    try {
      const { pushManager } = await navigator.serviceWorker.ready;
      await (await pushManager.getSubscription())?.unsubscribe();
      const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
      const sent = await alertsOn(sub.toJSON());
      setEndpoint(sub.endpoint);
      report(sent);
    } catch {
      setNote(
        {
          denied: BLOCKED,
          default: "Alerts are not on yet. Tap the button again and choose Allow.",
          granted: "This browser would not turn alerts on. Chrome, Edge, Firefox and Safari can.",
        }[Notification.permission],
      );
    }
  }

  async function sendTest() {
    shown.current = false;
    report(await testAlert(endpoint));
  }

  async function turnOff() {
    const { pushManager } = await navigator.serviceWorker.ready;
    await (await pushManager.getSubscription())?.unsubscribe();
    await alertsOff(endpoint);
    setNote("Alerts are off on this device.");
  }

  if (support === "install") {
    return <p className="mt-3 max-w-prose">First add CareerRadar to your home screen: tap Share, then Add to Home Screen. Open it from there and come back here.</p>;
  }
  if (support === "no") return <p className="mt-3">This browser cannot show alerts.</p>;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {on ? (
        <>
          <button type="button" disabled={pending} onClick={() => start(sendTest)} className="btn">
            Send a test alert
          </button>
          <button type="button" disabled={pending} onClick={() => start(turnOff)} className="btn">
            Turn off on this device
          </button>
        </>
      ) : (
        <button type="button" disabled={pending || support === "checking"} onClick={() => start(turnOn)} className="btn btn-main">
          Turn on alerts on this device
        </button>
      )}
      <p role="status" className="basis-full">
        {note}
      </p>
    </div>
  );
}
