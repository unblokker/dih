importScripts("/assets/core/runtime.js");
importScripts("/assets/ctrl/sw.js");

const CTRL_KEY = "$" + "scram" + "jetController";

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
        const controller = globalThis[CTRL_KEY];
        if (controller && controller.shouldRoute(event)) {
          return await controller.route(event);
        }
        return await fetch(event.request);
      } catch (err) {
        return new Response("Worker Error: " + (err?.message || err), {
          status: 500,
          headers: { "Content-Type": "text/plain" },
        });
      }
    })()
  );
});
