import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import express from "express";
import { scramjetPath as coreDir } from "@mercuryworkshop/scramjet/path";
import { createBareServer } from "@tomphttp/bare-server-node";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const dirOf = (specifier) => path.dirname(require.resolve(specifier));

const ctrlDir = dirOf("@mercuryworkshop/scramjet-controller");
const utilsDir = dirOf("@mercuryworkshop/scramjet-utils");
const netDir = dirOf("@mercuryworkshop/bare-transport");

const relayServer = createBareServer("/api/relay/");
const app = express();
const PORT = Number(process.env.PORT || 8080);

app.use((_req, res, next) => {
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  next();
});

// Neutral public asset routes
app.get("/assets/core.js", (_req, res) => res.sendFile(path.join(coreDir, "scramjet.js")));
app.get("/assets/core.wasm", (_req, res) => res.sendFile(path.join(coreDir, "scramjet.wasm")));
app.get("/assets/api.js", (_req, res) => res.sendFile(path.join(ctrlDir, "controller.api.js")));
app.get("/assets/sw-core.js", (_req, res) => res.sendFile(path.join(ctrlDir, "controller.sw.js")));
app.get("/assets/boot.js", (_req, res) => res.sendFile(path.join(ctrlDir, "controller.inject.js")));
app.get("/assets/plugins.js", (_req, res) => res.sendFile(path.join(utilsDir, "scramjet-utils.js")));
app.use("/assets/net/", express.static(netDir));

// Server-side AI proxy routes (reads Render Environment Variables)
app.post("/api/ai/gemini", express.json({ limit: "1mb" }), async (req, res) => {
  const keys = (process.env.GEMINI_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
  if (!keys.length) return res.status(500).json({ error: { message: "GEMINI_API_KEY not set on server" } });

  const { model, messages } = req.body || {};
  if (!model || !Array.isArray(messages)) return res.status(400).json({ error: { message: "Invalid request" } });

  let lastStatus = 500;
  let lastData = { error: { message: "Upstream request failed" } };

  for (const key of keys) {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: String(m.text ?? "") }],
          })),
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
      }
    );

    if (upstream.ok) return res.json(await upstream.json());

    lastStatus = upstream.status;
    lastData = await upstream.json().catch(() => ({ error: { message: `HTTP ${upstream.status}` } }));
    if (![429, 403].includes(upstream.status)) break;
  }

  res.status(lastStatus).json(lastData);
});

app.post("/api/ai/claude", express.json({ limit: "1mb" }), async (req, res) => {
  const keys = (process.env.CLAUDE_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
  if (!keys.length) return res.status(500).json({ error: { message: "CLAUDE_API_KEY not set on server" } });

  const { model, messages } = req.body || {};
  if (!model || !Array.isArray(messages)) return res.status(400).json({ error: { message: "Invalid request" } });

  let lastStatus = 500;
  let lastData = { error: { message: "Upstream request failed" } };

  for (const key of keys) {
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 2048,
        messages: messages.map((m) => ({ role: m.role, content: String(m.text ?? "") })),
      }),
    });

    if (upstream.ok) return res.json(await upstream.json());

    lastStatus = upstream.status;
    lastData = await upstream.json().catch(() => ({ error: { message: `HTTP ${upstream.status}` } }));
    if (![429, 403].includes(upstream.status)) break;
  }

  res.status(lastStatus).json(lastData);
});

// Frontend
app.use(express.static(path.join(__dirname, "public")));

const handleRequest = (req, res) => {
  if (relayServer.shouldRoute(req)) {
    relayServer.routeRequest(req, res);
    return;
  }
  app(req, res);
};

export default handleRequest;

if (!process.env.VERCEL) {
  const server = http.createServer(handleRequest);
  server.on("upgrade", (req, socket, head) => {
    if (relayServer.shouldRoute(req)) {
      relayServer.routeUpgrade(req, socket, head);
      return;
    }
    socket.end();
  });

  server.listen(PORT, () => {
    console.log(`Pixelated listening at http://localhost:${PORT}`);
  });
}
