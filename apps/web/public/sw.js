// Terminal Buddy service worker: shows run notifications and makes the app installable.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Terminal Buddy", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Terminal Buddy", {
      body: data.body || "",
      tag: data.tag || "tb",
      // "Running" updates replace each other quietly; the final pass/fail buzzes.
      renotify: !data.silent,
      silent: !!data.silent,
      icon: "/icon-192.png",
      ...(data.silent ? {} : { vibrate: [120, 60, 120] }),
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const w of windows) if ("focus" in w) return w.focus();
      return self.clients.openWindow("/");
    }),
  );
});

// A fetch handler (pass-through) keeps older Chrome versions treating the app as installable.
self.addEventListener("fetch", () => {});
