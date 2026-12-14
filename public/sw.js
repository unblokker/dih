importScripts("/assets/ctrl/sw.js");

const CTRL_KEY = atob("JHNjcmFtamV0Q29udHJvbGxlcg==");

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const controller = globalThis[CTRL_KEY];
  if (controller && controller.shouldRoute(event)) {
    event.respondWith(
      Promise.resolve(controller.route(event)).catch((err) => {
        return new Response("Worker Error: " + (err?.message || err), {
          status: 500,
          headers: { "Content-Type": "text/plain" },
        });
      })
    );
  }
});
