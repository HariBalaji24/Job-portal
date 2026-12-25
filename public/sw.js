// Shows alerts sent by src/lib/alerts.ts, and one page when there is no internet.
// It never keeps a page of yours, because anyone holding the phone could open it.
const OFFLINE = "offline-2";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(OFFLINE).then((cache) => cache.add(new Request("/offline.html", { cache: "reload" }))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== OFFLINE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match("/offline.html")));
});

self.addEventListener("push", (event) => {
  const { title, body, url } = event.data.json();
  event.waitUntil(
    self.registration
      .showNotification(title, { body, icon: "/icon-192.png", badge: "/icon-badge.png", data: { url } })
      // Lets the Profile page confirm that alerts really reach this device.
      .then(() => self.clients.matchAll({ type: "window", includeUncontrolled: true }))
      .then((pages) => pages.forEach((page) => page.postMessage("alert-shown"))),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
