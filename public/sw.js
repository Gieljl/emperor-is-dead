// The service worker: shows a notification when it is the player's turn in an
// online game while the app is closed, and opens that game when it is tapped.
// It answers no requests: the pages and files come from the site as before.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let msg = { title: "Your turn", body: "", url: self.registration.scope, tag: "game" };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch {
    /* a plain or empty message: show the default */
  }
  event.waitUntil(
    self.registration.showNotification(msg.title, {
      body: msg.body,
      tag: msg.tag,
      renotify: true,
      icon: self.registration.scope + "icon-192.png",
      badge: self.registration.scope + "icon-192.png",
      data: { url: msg.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || self.registration.scope;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // An open window of the game goes to that game: it reads it from the address.
      for (const client of windows) {
        if (client.url.startsWith(self.registration.scope) && "navigate" in client) {
          await client.focus();
          return client.navigate(url);
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
