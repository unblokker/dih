importScripts("/scram/scramjet.js");
importScripts("/controller/controller.sw.js");

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  event.respondWith(
    (async () => {
      try {
        const controller = globalThis.$scramjetController;
        if (controller && controller.shouldRoute(event)) {
          return await controller.route(event);
        }
        return await fetch(event.request);
      } catch (err) {
        return new Response("Service Worker Error: " + (err?.message || err), {
          status: 500,
          headers: { "Content-Type": "text/plain" },
        });
      }
    })()
  );
});
