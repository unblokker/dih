import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import express from "express";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { createBareServer } from "@tomphttp/bare-server-node";
import { server as wispServer } from "@mercuryworkshop/wisp-js/server";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

function resolvePkgDir(pkg, probeFile) {
  const candidates = [];
  try {
    candidates.push(path.dirname(require.resolve(pkg)));
  } catch {}
  const parts = pkg.split("/");
  for (const base of [process.cwd(), __dirname, "/var/task"]) {
    candidates.push(path.join(base, "node_modules", ...parts, "dist"));
    candidates.push(path.join(base, "node_modules", ...parts));
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, probeFile))) return dir;
  }
  return candidates[0];
}

const coreDir = fs.existsSync(path.join(scramjetPath, "scramjet.js"))
  ? scramjetPath
  : resolvePkgDir("@mercuryworkshop/scramjet", "scramjet.js");
const ctrlDir = resolvePkgDir("@mercuryworkshop/scramjet-controller", "controller.sw.js");
const utilsDir = resolvePkgDir("@mercuryworkshop/scramjet-utils", "scramjet-utils.js");
const netDir = resolvePkgDir("@mercuryworkshop/bare-transport", "index.mjs");
const curlDir = resolvePkgDir("@mercuryworkshop/libcurl-transport", "index.mjs");

const httpAgent = new http.Agent({ keepAlive: false, maxSockets: Infinity });
const httpsAgent = new https.Agent({ keepAlive: false, maxSockets: Infinity });

const syncServer = createBareServer("/api/sync/", {
  httpAgent,
  httpsAgent,
  connectionLimiter: {
    maxConnectionsPerIP: 5000,
    windowDuration: 60,
    blockDuration: 1,
  },
});

const app = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

app.get("/api/capabilities", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ ws: !process.env.VERCEL });
});

app.get("/sw.js", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Service-Worker-Allowed", "/");
  res.type("application/javascript");
  res.sendFile(path.join(__dirname, "public", "sw.js"));
});

app.get(["/", "/index.html"], (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/assets/core/runtime.js", (_req, res) => {
  res.type("application/javascript");
  res.sendFile(path.join(coreDir, "scramjet.js"));
});
app.get("/assets/core/runtime.wasm", (_req, res) => {
  res.type("application/wasm");
  res.sendFile(path.join(coreDir, "scramjet.wasm"));
});
app.get("/assets/ctrl/api.js", (_req, res) => {
  res.type("application/javascript");
  res.sendFile(path.join(ctrlDir, "controller.api.js"));
});
app.get("/assets/ctrl/sw.js", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.type("application/javascript");
  res.sendFile(path.join(ctrlDir, "controller.sw.js"));
});
app.get("/assets/ctrl/inject.js", (_req, res) => {
  res.type("application/javascript");
  res.sendFile(path.join(ctrlDir, "controller.inject.js"));
});
app.use("/assets/ctrl/", express.static(ctrlDir));
app.get("/assets/lib/utils.js", (_req, res) => {
  res.type("application/javascript");
  res.sendFile(path.join(utilsDir, "scramjet-utils.js"));
});
app.use("/assets/net/", express.static(netDir));
app.use("/assets/curl/", express.static(curlDir));

const FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || "AIzaSyBhA-QbHGTeiea_LOcSFXWYzo1Mt0YSJh8";
const tokenCache = new Map();
const aiRateLimit = new Map();

const ALLOWED_GEMINI_MODELS = new Set(["gemini-3.5-flash-lite", "gemini-3.8-flash"]);
const ALLOWED_CLAUDE_MODELS = new Set(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]);

async function verifyFirebaseToken(idToken) {
  if (!idToken || typeof idToken !== "string" || idToken.length > 4096) return null;
  const cached = tokenCache.get(idToken);
  if (cached && cached.exp > Date.now()) return cached.user;

  const r = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!r.ok) return null;
  const data = await r.json().catch(() => null);
  const user = data?.users?.[0];
  if (!user || user.disabled) return null;
  tokenCache.set(idToken, { user, exp: Date.now() + 60_000 });
  if (tokenCache.size > 500) tokenCache.clear();
  return user;
}

function checkAiRateLimit(uid) {
  const now = Date.now();
  const list = (aiRateLimit.get(uid) || []).filter((t) => now - t < 60_000);
  if (list.length >= 20) return false;
  list.push(now);
  aiRateLimit.set(uid, list);
  return true;
}

app.post("/api/ai", express.json({ limit: "512kb" }), async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const user = await verifyFirebaseToken(idToken);
    if (!user) return res.status(401).json({ error: "Sign in required" });
    if (!checkAiRateLimit(user.localId)) return res.status(429).json({ error: "Rate limit exceeded. Wait a moment." });

    const { model, messages } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 60) {
      return res.status(400).json({ error: "Invalid message history" });
    }

    const cleanMessages = messages
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && m.text.trim())
      .map((m) => ({ role: m.role, text: m.text.slice(0, 12000) }));

    if (cleanMessages.length === 0) return res.status(400).json({ error: "Empty prompt" });

    if (ALLOWED_CLAUDE_MODELS.has(model)) {
      const keys = (process.env.CLAUDE_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
      if (keys.length === 0) return res.status(500).json({ error: "CLAUDE_API_KEY is not configured on the server" });

      let lastErr = "Claude request failed";
      for (const key of keys) {
        const r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model,
            max_tokens: 2048,
            messages: cleanMessages.map((m) => ({ role: m.role, content: m.text })),
          }),
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok) return res.json({ text: data.content?.[0]?.text || "(no response)" });
        lastErr = data.error?.message || `HTTP ${r.status}`;
        if (![429, 403].includes(r.status)) break;
      }
      return res.status(502).json({ error: lastErr });
    }

    if (ALLOWED_GEMINI_MODELS.has(model)) {
      const keys = (process.env.GEMINI_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
      if (keys.length === 0) return res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server" });

      let lastErr = "Gemini request failed";
      for (const key of keys) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const r = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            contents: cleanMessages.map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.text }],
            })),
            generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
          }),
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok) return res.json({ text: data.candidates?.[0]?.content?.parts?.[0]?.text || "(no response)" });
        lastErr = data.error?.message || `HTTP ${r.status}`;
        if (![429, 403].includes(r.status)) break;
      }
      return res.status(502).json({ error: lastErr });
    }

    return res.status(400).json({ error: "Unsupported AI model" });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Server AI error" });
  }
});

app.use(express.static(path.join(__dirname, "public")));

const handleRequest = (req, res) => {
  if (syncServer.shouldRoute(req)) {
    if (process.env.VERCEL) {
      res.setHeader("Connection", "close");
    }
    // Fix 411 Length Required on POST beacons by preserving Content-Length into x-bare-headers
    if (req.headers["x-bare-headers"] && req.headers["content-length"] !== undefined) {
      try {
        const bh = JSON.parse(req.headers["x-bare-headers"]);
        const hasCL = Object.keys(bh).some((k) => k.toLowerCase() === "content-length");
        if (!hasCL) {
          bh["Content-Length"] = String(req.headers["content-length"]);
          req.headers["x-bare-headers"] = JSON.stringify(bh);
        }
      } catch {}
    }
    syncServer.routeRequest(req, res);
    return;
  }
  app(req, res);
};

export default handleRequest;

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3000;
  const server = http.createServer(handleRequest);
  server.on("upgrade", (req, socket, head) => {
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    if (pathname.startsWith("/api/ws")) {
      req.url = "/wisp/";
      wispServer.routeRequest(req, socket, head);
      return;
    }
    if (syncServer.shouldRoute(req)) {
      syncServer.routeUpgrade(req, socket, head);
      return;
    }
    socket.end();
  });
  server.listen(port, () => {
    console.log(`Pixelated listening on http://localhost:${port}`);
  });
}
