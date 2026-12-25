// Chrome offers an install once per page load, often before the Profile page is
// open. NavLinks is on every page, so it loads this and the offer is kept.
type InstallOffer = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();
const set = (value: InstallOffer | null) => {
  offer = value;
  listeners.forEach((tell) => tell());
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => set(event as InstallOffer));
  window.addEventListener("appinstalled", () => set(null));
}

export const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
export const canInstall = () => offer !== null;

/** Shows the phone's own install question. An offer works only once. */
export async function install() {
  const { outcome } = (await offer?.prompt()) ?? { outcome: "dismissed" };
  set(null);
  return outcome === "accepted";
}
