importScripts("/assets/ctrl/sw.js");

const CTRL_KEY = atob("JHNjcmFtamV0Q29udHJvbGxlcg==");

let adblockEnabled = true;

const BLOCKED_HOSTS = [
  "doubleclick.net",
  "googlesyndication.com",
  "googleadservices.com",
  "google-analytics.com",
  "googletagmanager.com",
  "pagead2.googlesyndication.com",
  "adservice.google.com",
  "amazon-adsystem.com",
  "taboola.com",
  "outbrain.com",
  "criteo.com",
  "pubmatic.com",
  "rubiconproject.com",
  "openx.net",
  "scorecardresearch.com",
  "quantserve.com",
  "clarity.ms",
  "hotjar.com",
  "adnxs.com",
  "adsafeprotected.com",
  "moatads.com",
  "casalemedia.com",
  "3lift.com",
  "bidswitch.net",
  "demdex.net",
  "omtrdc.net",
];

const BLOCKED_PATH_HINTS = [
  "bing.com/fd/ls/",
  "bing.com/th?",
  "poki.com/ads",
  "a.poki.com/",
  "t.poki.com/",
];

function extractTargetUrl(reqUrl) {
  try {
    const idx = reqUrl.indexOf("/~/app/");
    if (idx === -1) return "";
    const after = reqUrl.slice(idx + 7);
    const parts = after.split("/");
    const encoded = parts.slice(2).join("/");
    return decodeURIComponent(encoded).toLowerCase();
  } catch {
    return reqUrl.toLowerCase();
  }
}

function shouldBlockUrl(targetUrl) {
  if (!adblockEnabled || !targetUrl) return false;
  let host = "";
  try {
    host = new URL(targetUrl).hostname.toLowerCase();
  } catch {
    return false;
  }
  for (const h of BLOCKED_HOSTS) {
    if (host === h || host.endsWith("." + h)) return true;
  }
  for (const p of BLOCKED_PATH_HINTS) {
    if (targetUrl.includes(p)) return true;
  }
  return false;
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SET_ADBLOCK") {
    adblockEnabled = !!event.data.enabled;
  }
});

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const controller = globalThis[CTRL_KEY];
  if (controller && controller.shouldRoute(event)) {
    const targetUrl = extractTargetUrl(event.request.url);
    if (shouldBlockUrl(targetUrl)) {
      if (event.request.destination === "script") {
        event.respondWith(
          new Response("", {
            status: 200,
            headers: { "Content-Type": "application/javascript" },
          })
        );
      } else {
        event.respondWith(new Response(null, { status: 204 }));
      }
      return;
    }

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
