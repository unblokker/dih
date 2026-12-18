
Updated **Pixel AI** to properly render LaTeX math symbols and equations (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`) using **KaTeX** proxied through your own server (`/api/katex/*` so school/network filters won't block it), plus a built-in Unicode/HTML math fallback.

Here are the **3 updated files**: **`server.js`**, **`public/index.html`**, and **`public/script1.js`**.

---

### 1. Full updated `server.js` (root folder)

```js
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

app.get("/emu.html", (_req, res) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "emu.html"));
});

app.use("/roms", (_req, res, next) => {
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  next();
});
app.use("/sources", (_req, res, next) => {
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  next();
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

/* ==================== SMART SEARCH AGGREGATOR ==================== */
function decodeEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const SEARCH_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function searchDuckDuckGo(q) {
  const r = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
    headers: { "User-Agent": SEARCH_UA, "Accept-Language": "en-US,en;q=0.9" },
  });
  if (!r.ok) return [];
  const html = await r.text();
  if (html.includes("anonymized error code") || html.includes("anomaly-modal")) return [];

  const results = [];
  const blocks = html.split(/class="result\s+results_links/i).slice(1);
  for (const blk of blocks) {
    const linkMatch = blk.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;
    let url = decodeEntities(linkMatch[1]);
    if (url.startsWith("//")) url = "https:" + url;
    try {
      const parsed = new URL(url);
      const uddg = parsed.searchParams.get("uddg");
      if (uddg) url = uddg;
    } catch {}
    if (!/^https?:\/\//i.test(url)) continue;
    const title = decodeEntities(linkMatch[2]);
    const snipMatch = blk.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>|class="result__snippet"[^>]*>([\s\S]*?)<\/div>/i);
    const snippet = decodeEntities(snipMatch?.[1] || snipMatch?.[2] || "");
    if (title) results.push({ title, url, snippet });
    if (results.length >= 12) break;
  }
  return results;
}

async function searchBing(q) {
  const r = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(q)}&setlang=en`, {
    headers: { "User-Agent": SEARCH_UA, "Accept-Language": "en-US,en;q=0.9" },
  });
  if (!r.ok) return [];
  const html = await r.text();
  const results = [];
  const algoRx = /<li class="b_algo"[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = algoRx.exec(html)) !== null) {
    const blk = m[1];
    const linkMatch = blk.match(/<h2[^>]*>[\s\S]*?<a[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;
    const url = decodeEntities(linkMatch[1]);
    const title = decodeEntities(linkMatch[2]);
    const snipMatch = blk.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const snippet = decodeEntities(snipMatch?.[1] || "");
    if (title && /^https?:\/\//i.test(url)) results.push({ title, url, snippet });
    if (results.length >= 12) break;
  }
  return results;
}

async function searchWikipedia(q) {
  const r = await fetch(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=8&format=json&utf8=1`,
    { headers: { "User-Agent": "PixelatedApp/1.0" } }
  );
  if (!r.ok) return { instant: null, results: [] };
  const data = await r.json().catch(() => null);
  const items = data?.query?.search || [];
  const results = items.map((it) => ({
    title: `${it.title} - Wikipedia`,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(it.title.replace(/ /g, "_"))}`,
    snippet: decodeEntities(it.snippet || ""),
  }));
  let instant = null;
  if (items[0]) {
    const sumRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(items[0].title.replace(/ /g, "_"))}`,
      { headers: { "User-Agent": "PixelatedApp/1.0" } }
    ).catch(() => null);
    if (sumRes && sumRes.ok) {
      const sum = await sumRes.json().catch(() => null);
      if (sum?.extract && sum.type !== "disambiguation") {
        instant = {
          title: sum.title,
          extract: sum.extract.slice(0, 420),
          url: sum.content_urls?.desktop?.page || results[0]?.url,
        };
      }
    }
  }
  return { instant, results };
}

app.get("/api/search", async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 300);
  if (!q) return res.status(400).json({ error: "Missing query" });
  try {
    const [ddgRes, bingRes, wikiRes] = await Promise.allSettled([
      searchDuckDuckGo(q),
      searchBing(q),
      searchWikipedia(q),
    ]);

    const ddg = ddgRes.status === "fulfilled" ? ddgRes.value : [];
    const bing = bingRes.status === "fulfilled" ? bingRes.value : [];
    const wiki = wikiRes.status === "fulfilled" ? wikiRes.value : { instant: null, results: [] };

    let results = [];
    let source = "";
    if (ddg.length > 0) {
      results = ddg;
      source = "DuckDuckGo";
    } else if (bing.length > 0) {
      results = bing;
      source = "Bing";
    } else if (wiki.results.length > 0) {
      results = wiki.results;
      source = "Wikipedia";
    }

    return res.json({ q, source, instant: wiki.instant, results });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Search failed", results: [] });
  }
});

/* ==================== GAME BOXART PROXY ==================== */
const ALLOWED_BOXART_SYSTEMS = new Set([
  "Nintendo - Nintendo 64",
  "Nintendo - Super Nintendo Entertainment System",
  "Nintendo - Nintendo Entertainment System",
  "Nintendo - Game Boy Advance",
  "Nintendo - Game Boy",
  "Nintendo - Game Boy Color",
  "Nintendo - Nintendo DS",
  "Sega - Mega Drive - Genesis",
]);

const boxartCache = new Map();

function isSafeBoxartFile(f) {
  return (
    typeof f === "string" &&
    f.length > 0 &&
    f.length <= 200 &&
    !f.includes("/") &&
    !f.includes("\\") &&
    !f.includes("..") &&
    /\.(png|jpe?g)$/i.test(f)
  );
}

app.get("/api/boxart", async (req, res) => {
  const sys = String(req.query.sys || "").trim();
  const file = String(req.query.file || "").trim();
  const alt = String(req.query.alt || "").trim();

  if (!ALLOWED_BOXART_SYSTEMS.has(sys) || !isSafeBoxartFile(file)) {
    return res.status(400).send("Invalid boxart parameters");
  }

  const cacheKey = `${sys}|${file}|${alt}`;
  const cached = boxartCache.get(cacheKey);
  if (cached && cached.exp > Date.now()) {
    if (!cached.buf) return res.status(404).send("Boxart not found");
    res.setHeader("Content-Type", cached.type);
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.send(cached.buf);
  }

  const filesToTry = [file];
  if (alt && isSafeBoxartFile(alt)) filesToTry.push(alt);

  const repo = sys.replace(/ /g, "_");
  const urls = [];
  for (const f of filesToTry) {
    urls.push(`https://thumbnails.libretro.com/${encodeURIComponent(sys)}/Named_Boxarts/${encodeURIComponent(f)}`);
    urls.push(`https://raw.githubusercontent.com/libretro-thumbnails/${encodeURIComponent(repo)}/master/Named_Boxarts/${encodeURIComponent(f)}`);
  }

  for (const url of urls) {
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": "PixelatedApp/1.0" },
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      const type = r.headers.get("content-type") || "image/png";
      if (buf.length <= 500_000) {
        if (boxartCache.size >= 100) boxartCache.clear();
        boxartCache.set(cacheKey, { buf, type, exp: Date.now() + 3_600_000 });
      }
      res.setHeader("Content-Type", type);
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(buf);
    } catch {}
  }

  if (boxartCache.size >= 100) boxartCache.clear();
  boxartCache.set(cacheKey, { buf: null, type: "", exp: Date.now() + 300_000 });
  return res.status(404).send("Boxart not found");
});

/* ==================== RETROBREWS PROXY ==================== */
const ALLOWED_RETROBREWS_REPOS = new Set([
  "nes-games",
  "snes-games",
  "gba-games",
  "gbc-games",
  "md-games",
]);

const RETROBREWS_MIME = {
  ".xml": "application/xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".zip": "application/zip",
};

const ALLOWED_RETROBREWS_EXTS = new Set([
  ".xml", ".png", ".jpg", ".jpeg", ".gif",
  ".nes", ".unf", ".sfc", ".smc", ".fig",
  ".gba", ".gb", ".gbc", ".md", ".bin", ".gen", ".zip",
]);

app.get("/api/retrobrews/:repo/*", async (req, res) => {
  const repo = String(req.params.repo || "").trim();
  const relPath = String(req.params[0] || "").trim();

  if (
    !ALLOWED_RETROBREWS_REPOS.has(repo) ||
    !relPath ||
    relPath.length > 300 ||
    relPath.startsWith("/") ||
    relPath.includes("..") ||
    relPath.includes("\\") ||
    relPath.includes("\0")
  ) {
    return res.status(400).send("Invalid retrobrews path");
  }

  const ext = path.posix.extname(relPath.toLowerCase());
  if (!ALLOWED_RETROBREWS_EXTS.has(ext)) {
    return res.status(403).send("Disallowed file type");
  }

  const encodedPath = relPath.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  const upstreamUrls = [
    `https://cdn.jsdelivr.net/gh/retrobrews/${repo}@master/${encodedPath}`,
    `https://raw.githubusercontent.com/retrobrews/${repo}/master/${encodedPath}`,
  ];

  for (const url of upstreamUrls) {
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": "PixelatedApp/1.0" },
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      res.setHeader("Content-Type", RETROBREWS_MIME[ext] || "application/octet-stream");
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(buf);
    } catch {}
  }
  return res.status(404).send("Retrobrews asset not found");
});

/* ==================== EMULATORJS PROXY ==================== */
const EMU_MIME = {
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".data": "application/octet-stream",
  ".mem": "application/octet-stream",
};

const emuCache = new Map();

app.get("/api/emu/*", async (req, res) => {
  const relPath = String(req.params[0] || "").trim();
  if (
    !relPath ||
    relPath.length > 250 ||
    relPath.startsWith("/") ||
    relPath.includes("..") ||
    relPath.includes("\\") ||
    relPath.includes("\0")
  ) {
    return res.status(400).send("Invalid emulator path");
  }

  const cached = emuCache.get(relPath);
  if (cached && cached.exp > Date.now()) {
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Content-Type", cached.type);
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.send(cached.buf);
  }

  const ext = path.posix.extname(relPath.toLowerCase());
  const encodedPath = relPath.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  const url = `https://cdn.emulatorjs.org/stable/data/${encodedPath}`;

  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "PixelatedApp/1.0" },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return res.status(r.status).send("Emulator asset not found");
    const buf = Buffer.from(await r.arrayBuffer());
    const type = EMU_MIME[ext] || r.headers.get("content-type") || "application/octet-stream";
    if (buf.length <= 2_500_000) {
      if (emuCache.size >= 40) emuCache.clear();
      emuCache.set(relPath, { buf, type, exp: Date.now() + 3_600_000 });
    }
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.send(buf);
  } catch {
    return res.status(502).send("Failed to load emulator asset");
  }
});

/* ==================== KATEX MATH PROXY ==================== */
const KATEX_MIME = {
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

const katexCache = new Map();

app.get("/api/katex/*", async (req, res) => {
  const relPath = String(req.params[0] || "").trim();
  if (
    !relPath ||
    relPath.length > 150 ||
    relPath.startsWith("/") ||
    relPath.includes("..") ||
    relPath.includes("\\") ||
    relPath.includes("\0")
  ) {
    return res.status(400).send("Invalid katex path");
  }

  const cached = katexCache.get(relPath);
  if (cached && cached.exp > Date.now()) {
    res.setHeader("Content-Type", cached.type);
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.send(cached.buf);
  }

  const ext = path.posix.extname(relPath.toLowerCase());
  const encodedPath = relPath.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  const urls = [
    `https://cdn.jsdelivr.net/npm/katex@0.16.36/dist/${encodedPath}`,
    `https://unpkg.com/katex@0.16.36/dist/${encodedPath}`,
  ];

  for (const url of urls) {
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": "PixelatedApp/1.0" },
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      const type = KATEX_MIME[ext] || r.headers.get("content-type") || "application/octet-stream";
      if (buf.length <= 2_000_000) {
        if (katexCache.size >= 60) katexCache.clear();
        katexCache.set(relPath, { buf, type, exp: Date.now() + 86_400_000 });
      }
      res.setHeader("Content-Type", type);
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(buf);
    } catch {}
  }
  return res.status(404).send("KaTeX asset not found");
});

/* ==================== AI STREAMING & VISION (OPENAI + OPENROUTER + GEMINI) ==================== */
const FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || "AIzaSyBhA-QbHGTeiea_LOcSFXWYzo1Mt0YSJh8";
const tokenCache = new Map();
const aiRateLimit = new Map();

const ALLOWED_OPENROUTER_MODELS = new Set([
  "openrouter/free",
  "nvidia/nemotron-3.5-super-vl:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-31b-it:free",
  "z-ai/glm-5.3:free",
  "meta/muse-ember-1.1:free",
]);

const ALLOWED_OPENAI_MODELS = new Set([
  "gpt-6-luna",
  "gpt-6.2-sol",
  "gpt-6.3-astra",
]);

const ALLOWED_GEMINI_MODELS = new Set([
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-2.5-flash",
]);

const MATH_FORMAT_RULE = " When writing math equations or symbols, always use standard LaTeX delimiters ($...$ for inline math and $$...$$ for block equations).";

const PERSONA_PROMPTS = {
  general: "You are Pixel AI, a helpful, friendly, and clear assistant." + MATH_FORMAT_RULE,
  tutor: "You are Pixel AI in Study Tutor mode. Explain concepts step-by-step, check understanding, and break problems into clear pieces instead of just giving bare answers." + MATH_FORMAT_RULE,
  coder: "You are Pixel AI in Coder mode. Give clean, working, well-structured code with concise explanations and edge-case notes." + MATH_FORMAT_RULE,
  concise: "You are Pixel AI in Concise mode. Answer accurately in as few words/bullet points as possible." + MATH_FORMAT_RULE,
};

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
  if (list.length >= 25) return false;
  list.push(now);
  aiRateLimit.set(uid, list);
  return true;
}

function buildGeminiContents(messages) {
  const out = [];
  for (const m of messages) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    const parts = [];
    if (typeof m.text === "string" && m.text.trim()) {
      parts.push({ text: m.text.slice(0, 12000) });
    }
    if (typeof m.image === "string" && m.role === "user") {
      const match = m.image.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
      if (match && match[2].length <= 4_500_000) {
        parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
      }
    }
    if (parts.length > 0) {
      out.push({ role: m.role === "assistant" ? "model" : "user", parts });
    }
  }
  return out;
}

function buildChatCompletionsMessages(systemText, messages) {
  const out = [{ role: "system", content: systemText }];
  for (const m of messages) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    const text = typeof m.text === "string" ? m.text.trim().slice(0, 12000) : "";
    const hasImg =
      m.role === "user" &&
      typeof m.image === "string" &&
      /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(m.image) &&
      m.image.length <= 6_000_000;

    if (hasImg) {
      const content = [];
      if (text) content.push({ type: "text", text });
      content.push({ type: "image_url", image_url: { url: m.image } });
      out.push({ role: "user", content });
    } else if (text) {
      out.push({ role: m.role === "assistant" ? "assistant" : "user", content: text });
    }
  }
  return out;
}

async function pipeOpenAICompatibleStream(upstream, res) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const chunk = parsed.choices?.[0]?.delta?.content || "";
          if (chunk) {
            res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
          }
        } catch {}
      }
    }
  } finally {
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  }
}

app.post("/api/ai", express.json({ limit: "4mb" }), async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const user = await verifyFirebaseToken(idToken);
    if (!user) return res.status(401).json({ error: "Sign in required" });
    if (!checkAiRateLimit(user.localId)) return res.status(429).json({ error: "Rate limit exceeded. Wait a moment." });

    const { model, messages, persona, tabContext, stream } = req.body || {};
    const isOpenRouter = ALLOWED_OPENROUTER_MODELS.has(model);
    const isOpenAI = ALLOWED_OPENAI_MODELS.has(model);
    const isGemini = ALLOWED_GEMINI_MODELS.has(model);
    if (!isOpenRouter && !isOpenAI && !isGemini) {
      return res.status(400).json({ error: "Unsupported AI model" });
    }
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 60) {
      return res.status(400).json({ error: "Invalid message history" });
    }

    let systemText = PERSONA_PROMPTS[persona] || PERSONA_PROMPTS.general;
    if (tabContext && typeof tabContext === "object" && typeof tabContext.url === "string") {
      const safeTitle = String(tabContext.title || "").slice(0, 120);
      const safeUrl = String(tabContext.url || "").slice(0, 300);
      const safeText = String(tabContext.text || "").slice(0, 6000);
      systemText += `\n\nThe user has an active webpage open:\nTitle: ${safeTitle}\nURL: ${safeUrl}\nPage Excerpt:\n${safeText}`;
    }

    if (isOpenRouter) {
      const orKeys = (process.env.OPENROUTER_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
      if (orKeys.length === 0) return res.status(500).json({ error: "OPENROUTER_API_KEY is not configured on the server" });

      const orMessages = buildChatCompletionsMessages(systemText, messages);
      if (orMessages.length <= 1) return res.status(400).json({ error: "Empty prompt" });

      const referer = String(req.headers.origin || `https://${req.headers.host || "pixelated.app"}`).slice(0, 200);
      const orPayload = {
        model,
        messages: orMessages,
        temperature: 0.7,
        max_tokens: 2048,
        stream: !!stream,
      };

      if (stream) {
        let upstream = null;
        let lastErr = "OpenRouter stream failed";
        for (const key of orKeys) {
          const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${key}`,
              "HTTP-Referer": referer,
              "X-Title": "Pixelated AI",
            },
            body: JSON.stringify(orPayload),
          });
          if (r.ok && r.body) {
            upstream = r;
            break;
          }
          const errData = await r.json().catch(() => ({}));
          lastErr = errData.error?.message || `HTTP ${r.status}`;
          if (![429, 403, 502, 503].includes(r.status)) break;
        }
        if (!upstream) return res.status(502).json({ error: lastErr });
        await pipeOpenAICompatibleStream(upstream, res);
        return;
      }

      let lastErr = "OpenRouter request failed";
      for (const key of orKeys) {
        const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`,
            "HTTP-Referer": referer,
            "X-Title": "Pixelated AI",
          },
          body: JSON.stringify(orPayload),
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok) return res.json({ text: data.choices?.[0]?.message?.content || "(no response)" });
        lastErr = data.error?.message || `HTTP ${r.status}`;
        if (![429, 403, 502, 503].includes(r.status)) break;
      }
      return res.status(502).json({ error: lastErr });
    }

    if (isOpenAI) {
      const oaiKeys = (process.env.OPENAI_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
      if (oaiKeys.length === 0) return res.status(500).json({ error: "OPENAI_API_KEY is not configured on the server" });

      const oaiMessages = buildChatCompletionsMessages(systemText, messages);
      if (oaiMessages.length <= 1) return res.status(400).json({ error: "Empty prompt" });

      const oaiPayload = {
        model,
        messages: oaiMessages,
        max_completion_tokens: 4096,
        stream: !!stream,
      };

      if (stream) {
        let upstream = null;
        let lastErr = "OpenAI stream failed";
        for (const key of oaiKeys) {
          const r = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${key}`,
            },
            body: JSON.stringify(oaiPayload),
          });
          if (r.ok && r.body) {
            upstream = r;
            break;
          }
          const errData = await r.json().catch(() => ({}));
          lastErr = errData.error?.message || `HTTP ${r.status}`;
          if (![429, 403, 500, 502, 503].includes(r.status)) break;
        }
        if (!upstream) return res.status(502).json({ error: lastErr });
        await pipeOpenAICompatibleStream(upstream, res);
        return;
      }

      let lastErr = "OpenAI request failed";
      for (const key of oaiKeys) {
        const r = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`,
          },
          body: JSON.stringify(oaiPayload),
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok) return res.json({ text: data.choices?.[0]?.message?.content || "(no response)" });
        lastErr = data.error?.message || `HTTP ${r.status}`;
        if (![429, 403, 500, 502, 503].includes(r.status)) break;
      }
      return res.status(502).json({ error: lastErr });
    }

    const contents = buildGeminiContents(messages);
    if (contents.length === 0) return res.status(400).json({ error: "Empty prompt" });

    const keys = (process.env.GEMINI_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
    if (keys.length === 0) return res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server" });

    const payload = {
      systemInstruction: { parts: [{ text: systemText }] },
      contents,
      generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
    };

    if (stream) {
      let upstream = null;
      let lastErr = "Gemini stream failed";
      for (const key of keys) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
        const r = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(payload),
        });
        if (r.ok && r.body) {
          upstream = r;
          break;
        }
        const errData = await r.json().catch(() => ({}));
        lastErr = errData.error?.message || `HTTP ${r.status}`;
        if (![429, 403].includes(r.status)) break;
      }

      if (!upstream) return res.status(502).json({ error: lastErr });

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === "[DONE]") continue;
            try {
              const parsed = JSON.parse(jsonStr);
              const chunk = parsed.candidates?.[0]?.content?.parts?.[0]?.text || "";
              if (chunk) {
                res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
              }
            } catch {}
          }
        }
      } finally {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
      return;
    }

    let lastErr = "Gemini request failed";
    for (const key of keys) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(payload),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) return res.json({ text: data.candidates?.[0]?.content?.parts?.[0]?.text || "(no response)" });
      lastErr = data.error?.message || `HTTP ${r.status}`;
      if (![429, 403].includes(r.status)) break;
    }
    return res.status(502).json({ error: lastErr });
  } catch (err) {
    if (!res.headersSent) return res.status(500).json({ error: err?.message || "Server AI error" });
    res.end();
  }
});

app.use(express.static(path.join(__dirname, "public")));

const handleRequest = (req, res) => {
  if (syncServer.shouldRoute(req)) {
    if (process.env.VERCEL) {
      res.setHeader("Connection", "close");
    }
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
```

---

### 2. Full updated `public/index.html`

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link id="faviconLink" rel="icon" href="data:,">
<title>Pixelated</title>
<link rel="stylesheet" href="/api/katex/katex.min.css">
<script defer src="/api/katex/katex.min.js"></script>
<script src="/assets/core/runtime.js"></script>
<script src="/assets/ctrl/api.js"></script>
<script src="/assets/lib/utils.js"></script>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{height:100%;overflow:hidden}
body{background:#0a0a0f;font-family:'Courier New',monospace;color:#e0e0e0;display:flex;flex-direction:column;height:100vh}
body::before{content:'';position:fixed;inset:0;background:linear-gradient(rgba(120,0,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(120,0,255,.06) 1px,transparent 1px);background-size:40px 40px;opacity:.45;pointer-events:none;z-index:0}

.auth-overlay,.modal-overlay{position:fixed;inset:0;background:rgba(10,10,15,.92);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;z-index:9999;opacity:0;pointer-events:none;transition:opacity .25s ease;padding:16px}
.auth-overlay.show,.modal-overlay.show{opacity:1;pointer-events:all}
.auth-box,.modal-box{width:100%;max-width:420px;padding:28px;background:rgba(18,18,32,.98);border:1px solid rgba(120,0,255,.35);border-radius:16px;box-shadow:0 0 60px rgba(124,58,237,.2);max-height:90vh;overflow-y:auto}
.modal-box.wide{max-width:560px}
.auth-box h2,.modal-box h2{font-size:19px;background:linear-gradient(135deg,#a855f7,#6366f1,#06b6d4);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:6px;letter-spacing:2px}
.auth-box p,.modal-sub{font-size:12px;color:#777;margin-bottom:14px}
.auth-box input,.modal-box input,.modal-box textarea,.modal-box select{width:100%;padding:10px 12px;background:rgba(30,30,50,.65);border:1px solid rgba(120,0,255,.22);border-radius:8px;color:#e0e0e0;font-family:inherit;font-size:13px;outline:none;margin-bottom:10px}
.auth-box input:focus,.modal-box input:focus,.modal-box textarea:focus{border-color:rgba(120,0,255,.65)}
.modal-box input:disabled{opacity:.55;cursor:not-allowed}
.auth-box input::placeholder,.modal-box input::placeholder,.modal-box textarea::placeholder{color:#555}
.auth-avatar-upload{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.auth-avatar-preview{width:48px;height:48px;border-radius:10px;background:rgba(30,30,50,.6);border:1px solid rgba(120,0,255,.25);display:flex;align-items:center;justify-content:center;cursor:pointer;overflow:hidden;flex-shrink:0}
.auth-avatar-preview img{width:100%;height:100%;object-fit:cover}
.auth-avatar-upload span{font-size:11px;color:#777}
.auth-btn,.primary-btn{width:100%;padding:10px 14px;background:linear-gradient(135deg,#7c3aed,#4f46e5);border:none;border-radius:8px;color:#fff;font-family:inherit;font-size:12px;font-weight:bold;cursor:pointer;letter-spacing:1px;transition:all .2s}
.auth-btn:hover,.primary-btn:hover{transform:translateY(-1px);box-shadow:0 6px 20px rgba(124,58,237,.4)}
.secondary-btn{padding:8px 12px;background:rgba(35,35,60,.7);border:1px solid rgba(120,0,255,.25);border-radius:8px;color:#ccc;font-family:inherit;font-size:11px;cursor:pointer;transition:all .2s}
.secondary-btn:hover{border-color:rgba(120,0,255,.6);color:#fff}
.danger-btn{padding:8px 12px;background:rgba(255,80,80,.16);border:1px solid rgba(255,80,80,.35);border-radius:8px;color:#ff8080;font-family:inherit;font-size:11px;cursor:pointer;transition:all .2s}
.danger-btn:hover{background:rgba(255,80,80,.3)}
.auth-toggle{text-align:center;margin-top:14px;font-size:12px;color:#666}
.auth-toggle a{color:#a855f7;cursor:pointer;text-decoration:underline}
.auth-error{color:#ff6b6b;font-size:11px;margin-bottom:10px;min-height:16px}
.auth-cancel{text-align:center;margin-top:12px;font-size:11px;color:#666;cursor:pointer}
.auth-cancel:hover{color:#aaa}

.modal-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
.modal-close{background:none;border:none;color:#777;font-size:20px;cursor:pointer;padding:2px 8px;border-radius:6px}
.modal-close:hover{color:#fff;background:rgba(255,255,255,.08)}
.settings-tabs{display:flex;gap:6px;margin-bottom:16px;border-bottom:1px solid rgba(120,0,255,.2);padding-bottom:10px;flex-wrap:wrap}
.settings-tab{padding:7px 12px;border-radius:8px;background:rgba(30,30,50,.5);border:1px solid transparent;color:#888;font-family:inherit;font-size:11px;cursor:pointer;transition:all .2s}
.settings-tab.active{background:rgba(124,58,237,.22);border-color:rgba(120,0,255,.45);color:#fff}
.settings-pane{display:none}
.settings-pane.active{display:block}
.field-label{display:block;font-size:11px;color:#a855f7;margin-bottom:6px;letter-spacing:1px;text-transform:uppercase}
.preset-grid{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}
.btn-row{display:flex;gap:8px;align-items:center;margin-top:6px;margin-bottom:12px}
.checkbox-row{display:flex;align-items:center;gap:8px;font-size:12px;color:#ccc;margin-bottom:12px;cursor:pointer}
.checkbox-row input{width:auto;margin:0}

.tab-bar{display:flex;align-items:flex-end;padding:8px 8px 0;background:rgba(10,10,18,.95);gap:4px;z-index:100;flex-shrink:0;overflow-x:auto}
.tab{display:flex;align-items:center;gap:8px;padding:8px 14px;background:rgba(30,30,50,.4);border:1px solid rgba(120,0,255,.15);border-bottom:none;border-radius:10px 10px 0 0;cursor:pointer;font-size:12px;max-width:180px;min-width:100px;transition:all .2s ease;position:relative;user-select:none;flex-shrink:0}
.tab.active{background:rgba(30,30,55,.9);border-color:rgba(120,0,255,.4);box-shadow:0 -2px 12px rgba(124,58,237,.15) inset}
.tab:hover:not(.active){background:rgba(40,40,65,.6)}
.tab .tab-title{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tab .tab-close{width:16px;height:16px;display:flex;align-items:center;justify-content:center;border-radius:4px;font-size:14px;color:#666;transition:all .15s;flex-shrink:0}
.tab .tab-close:hover{background:rgba(255,80,80,.2);color:#ff6b6b}
.tab-add{width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:8px;cursor:pointer;font-size:18px;color:#888;transition:all .2s;flex-shrink:0;margin-bottom:2px}
.tab-add:hover{background:rgba(124,58,237,.2);color:#fff}

.bar{display:flex;align-items:center;gap:8px;padding:10px 14px;background:rgba(15,15,25,.95);border-bottom:1px solid rgba(120,0,255,.2);z-index:100;flex-shrink:0}
.logo{font-size:14px;font-weight:bold;background:linear-gradient(135deg,#a855f7,#6366f1,#06b6d4);-webkit-background-clip:text;-webkit-text-fill-color:transparent;letter-spacing:2px;text-transform:uppercase;cursor:pointer;user-select:none;flex-shrink:0}
.bar-input{flex:1;position:relative}
.bar-input input{width:100%;padding:9px 14px;background:rgba(30,30,50,.6);border:1px solid rgba(120,0,255,.2);border-radius:8px;color:#e0e0e0;font-family:inherit;font-size:13px;outline:none;transition:all .3s ease}
.bar-input input:focus{border-color:rgba(120,0,255,.6);box-shadow:0 0 20px rgba(124,58,237,.15)}
.bar-input input::placeholder{color:#555}
.btn-settings{display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 12px;background:rgba(30,30,50,.7);border:1px solid rgba(120,0,255,.3);border-radius:8px;color:#d8b4fe;font-family:inherit;font-size:12px;font-weight:bold;cursor:pointer;transition:all .25s ease;flex-shrink:0}
.btn-settings:hover{background:rgba(124,58,237,.25);border-color:rgba(168,85,247,.7);color:#fff;transform:translateY(-1px)}
.btn-settings svg{width:15px;height:15px}
.btn-ghost{padding:9px 11px;background:rgba(30,30,50,.6);border:1px solid rgba(120,0,255,.2);border-radius:8px;color:#aaa;font-family:inherit;font-size:13px;cursor:pointer;transition:all .25s ease;flex-shrink:0;display:flex;align-items:center;justify-content:center}
.btn-ghost:hover{border-color:rgba(120,0,255,.5);color:#fff}

.content{flex:1;position:relative;overflow:hidden;min-height:0}
.newtab{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;padding:0 16px;z-index:50;transition:opacity .4s ease,transform .4s ease}
.newtab.hidden{opacity:0;transform:scale(.96);pointer-events:none}
.clock{font-size:clamp(34px,6vw,60px);font-weight:bold;background:linear-gradient(135deg,#a855f7,#6366f1,#06b6d4);-webkit-background-clip:text;-webkit-text-fill-color:transparent;letter-spacing:4px;text-align:center;user-select:none}
.date{font-size:14px;color:#666;letter-spacing:3px;text-transform:uppercase;text-align:center}
.search-box{width:100%;max-width:520px;position:relative}
.search-box::after{content:'';position:absolute;bottom:0;left:0;width:0;height:2px;background:linear-gradient(90deg,#a855f7,#06b6d4);transition:width .4s cubic-bezier(.4,0,.2,1)}
.search-box:focus-within::after{width:100%}
.search-box input{width:100%;padding:13px 18px;background:rgba(30,30,50,.5);border:1px solid rgba(120,0,255,.2);border-radius:12px;color:#e0e0e0;font-family:inherit;font-size:15px;outline:none;transition:all .3s ease}
.search-box input:focus{border-color:rgba(120,0,255,.6);box-shadow:0 0 30px rgba(124,58,237,.2)}
.search-box input::placeholder{color:#555}
.tiles{display:flex;justify-content:center;flex-wrap:wrap;gap:16px}
.tile{width:90px;height:90px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;background:rgba(30,30,50,.4);border:1px solid rgba(120,0,255,.15);border-radius:14px;cursor:pointer;transition:all .25s ease;color:#aaa;font-size:11px}
.tile:hover{background:rgba(124,58,237,.15);border-color:rgba(120,0,255,.5);transform:translateY(-3px);box-shadow:0 6px 20px rgba(124,58,237,.2)}
.tile .icon{font-size:30px;display:flex;align-items:center;justify-content:center}
.tile .icon svg{width:28px;height:28px}
.tile.hidden{display:none}

.home-userbar{position:absolute;bottom:16px;left:16px;z-index:55;display:flex;align-items:center;gap:10px;padding:8px 12px;background:rgba(16,16,28,.9);border:1px solid rgba(120,0,255,.28);border-radius:12px;backdrop-filter:blur(8px);box-shadow:0 8px 24px rgba(0,0,0,.4);max-width:calc(100% - 32px)}
.home-userbar .hub-avatar{width:34px;height:34px;border-radius:9px;background:linear-gradient(135deg,#7c3aed,#4f46e5);display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:14px;color:#fff;overflow:hidden;position:relative;flex-shrink:0;cursor:pointer}
.home-userbar .hub-avatar img{width:100%;height:100%;object-fit:cover}
.home-userbar .hub-dot{position:absolute;bottom:2px;right:2px;width:8px;height:8px;border-radius:50%;background:#22c55e;border:1.5px solid #10101c}
.home-userbar .hub-dot.idle{background:#f59e0b}
.home-userbar .hub-dot.dnd{background:#ef4444}
.home-userbar .hub-dot.guest,.home-userbar .hub-dot.invisible{background:#666}
.home-userbar .hub-info{min-width:0;cursor:pointer}
.home-userbar .hub-name{font-size:12px;font-weight:bold;color:#e0e0e0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px}
.home-userbar .hub-role{font-size:9px;text-transform:uppercase;letter-spacing:1px;color:#777}
.home-userbar .hub-role.owner{color:#ff6b6b}
.home-userbar .hub-role.mod{color:#a855f7}
.home-userbar .hub-actions{display:flex;gap:6px;margin-left:4px}
.hub-btn{padding:5px 9px;border-radius:6px;background:rgba(124,58,237,.18);border:1px solid rgba(120,0,255,.3);color:#d8b4fe;font-family:inherit;font-size:10px;cursor:pointer;transition:all .2s}
.hub-btn:hover{background:rgba(124,58,237,.35);color:#fff}

.search-panel{position:absolute;inset:0;z-index:58;background:rgba(10,10,18,.98);overflow-y:auto;padding:24px;opacity:0;pointer-events:none;transition:opacity .25s ease}
.search-panel.active{opacity:1;pointer-events:all}
.search-container{max-width:760px;margin:0 auto}
.search-meta{font-size:11px;color:#777;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center}
.instant-box{background:rgba(6,182,212,.09);border:1px solid rgba(6,182,212,.3);border-radius:12px;padding:16px;margin-bottom:18px}
.instant-box h3{font-size:15px;color:#67e8f9;margin-bottom:6px}
.instant-box p{font-size:12px;color:#cbd5e1;line-height:1.55;margin-bottom:8px}
.search-card{background:rgba(24,24,42,.8);border:1px solid rgba(120,0,255,.18);border-radius:12px;padding:14px 16px;margin-bottom:12px;cursor:pointer;transition:all .2s}
.search-card:hover{border-color:rgba(120,0,255,.55);background:rgba(32,32,58,.9);transform:translateY(-1px)}
.search-card .sc-url{font-size:10px;color:#06b6d4;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.search-card .sc-title{font-size:14px;font-weight:bold;color:#c4b5fd;margin-bottom:5px}
.search-card .sc-snip{font-size:12px;color:#aaa;line-height:1.45}

.chat-panel{position:absolute;inset:0;display:flex;z-index:60;opacity:0;pointer-events:none;transition:opacity .3s ease;background:rgba(10,10,18,.98)}
.chat-panel.active{opacity:1;pointer-events:all}
.chat-sidebar{width:210px;border-right:1px solid rgba(120,0,255,.15);background:rgba(15,15,25,.95);display:flex;flex-direction:column;min-height:0}
.chat-sidebar-scroll{flex:1;overflow-y:auto;min-height:0}
.chat-sidebar-scroll::-webkit-scrollbar{width:4px}
.chat-sidebar-scroll::-webkit-scrollbar-thumb{background:rgba(120,0,255,.25);border-radius:2px}
.chat-sidebar h4{font-size:10px;color:#666;padding:12px 14px 6px;letter-spacing:1px;text-transform:uppercase;display:flex;align-items:center;justify-content:space-between}
.dm-add-btn{background:rgba(124,58,237,.2);border:1px solid rgba(120,0,255,.35);color:#d8b4fe;font-size:12px;cursor:pointer;padding:1px 6px;border-radius:4px;line-height:1.2}
.dm-add-btn:hover{background:rgba(124,58,237,.45);color:#fff}
.channel{padding:7px 14px;font-size:12px;color:#888;cursor:pointer;transition:all .15s;display:flex;align-items:center;gap:6px;position:relative}
.channel:hover{background:rgba(124,58,237,.1);color:#ccc}
.channel.active{background:rgba(124,58,237,.18);color:#fff;border-left:2px solid #7c3aed}
.channel .ch-icon{width:14px;height:14px;flex-shrink:0;opacity:.7;display:flex;align-items:center;justify-content:center}
.channel .ch-icon svg{width:14px;height:14px}
.channel .ch-label{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.channel .ping-badge{min-width:18px;height:18px;padding:0 5px;background:#ef4444;color:#fff;font-size:10px;font-weight:bold;border-radius:9px;display:flex;align-items:center;justify-content:center;line-height:1}
.dm-avatar-mini{width:18px;height:18px;border-radius:5px;background:linear-gradient(135deg,#7c3aed,#4f46e5);display:flex;align-items:center;justify-content:center;font-size:10px;color:#fff;overflow:hidden;flex-shrink:0}
.dm-avatar-mini img{width:100%;height:100%;object-fit:cover}
.chat-profile{padding:10px 12px;border-top:1px solid rgba(120,0,255,.15);display:flex;align-items:center;gap:8px;flex-shrink:0}
.chat-profile .avatar{width:32px;height:32px;border-radius:8px;background:linear-gradient(135deg,#7c3aed,#4f46e5);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:bold;color:#fff;flex-shrink:0;overflow:hidden;cursor:pointer;position:relative}
.chat-profile .avatar img{width:100%;height:100%;object-fit:cover}
.chat-profile .profile-info{flex:1;min-width:0;cursor:pointer}
.chat-profile .profile-name{font-size:12px;color:#e0e0e0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chat-profile .profile-role{font-size:9px;letter-spacing:1px;text-transform:uppercase}
.chat-profile .profile-role.owner{color:#ff6b6b}
.chat-profile .profile-role.mod{color:#a855f7}
.chat-profile .profile-role.user{color:#666}
.chat-profile .signout-btn{font-size:10px;color:#555;cursor:pointer;padding:4px 8px;border-radius:4px;transition:all .2s}
.chat-profile .signout-btn:hover{color:#ff6b6b;background:rgba(255,80,80,.1)}

.chat-main{flex:1;display:flex;flex-direction:column;min-width:0;position:relative}
.chat-header{display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid rgba(120,0,255,.2);background:rgba(15,15,25,.95)}
.chat-header h3{font-size:14px;color:#a855f7;letter-spacing:1px;display:flex;align-items:center;gap:6px;cursor:pointer}
.chat-header h3 svg{width:14px;height:14px}
.chat-messages{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px}
.chat-messages::-webkit-scrollbar{width:6px}
.chat-messages::-webkit-scrollbar-thumb{background:rgba(120,0,255,.3);border-radius:3px}
.msg{max-width:80%;padding:10px 14px;border-radius:12px;font-size:13px;line-height:1.5;word-wrap:break-word;display:flex;gap:8px;position:relative}
.msg .msg-avatar{width:30px;height:30px;border-radius:7px;background:linear-gradient(135deg,#7c3aed,#4f46e5);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:bold;color:#fff;flex-shrink:0;overflow:hidden;cursor:pointer}
.msg .msg-avatar img{width:100%;height:100%;object-fit:cover}
.msg .msg-body{flex:1;min-width:0}
.msg .msg-user{font-size:10px;margin-bottom:3px;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.msg .msg-username{cursor:pointer;font-weight:bold;color:#ddd}
.msg .msg-username:hover{text-decoration:underline;color:#fff}
.msg .role-badge{font-size:9px;padding:1px 5px;border-radius:3px}
.msg .role-badge.owner{background:rgba(255,50,50,.2);color:#ff6b6b}
.msg .role-badge.mod{background:rgba(124,58,237,.2);color:#a855f7}
.msg-actions{opacity:0;margin-left:auto;display:flex;gap:4px;align-items:center}
.msg:hover .msg-actions{opacity:1}
.msg-act-btn{background:none;border:none;color:#888;cursor:pointer;font-size:11px;padding:1px 4px;border-radius:4px}
.msg-act-btn:hover{color:#fff;background:rgba(255,255,255,.08)}
.msg-act-btn.del:hover{color:#ff6b6b}
.msg-reply-quote{border-left:2px solid #a855f7;padding:3px 8px;margin-bottom:5px;background:rgba(0,0,0,.22);border-radius:4px;font-size:11px;color:#aaa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:360px}
.msg-share-card{margin-top:6px;padding:8px 10px;background:rgba(6,182,212,.1);border:1px solid rgba(6,182,212,.3);border-radius:8px;cursor:pointer;transition:background .15s}
.msg-share-card:hover{background:rgba(6,182,212,.22)}
.msg-share-title{font-size:12px;font-weight:bold;color:#67e8f9}
.msg-share-url{font-size:10px;color:#888;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.msg-reactions{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.react-pill{padding:2px 6px;border-radius:10px;background:rgba(30,30,55,.85);border:1px solid rgba(120,0,255,.25);font-size:11px;color:#ccc;cursor:pointer;display:flex;align-items:center;gap:3px}
.react-pill.mine{background:rgba(124,58,237,.35);border-color:#a855f7;color:#fff}
.msg-react-bar{display:none;gap:3px;margin-top:4px}
.msg.show-react .msg-react-bar{display:flex}
.react-opt{background:rgba(20,20,35,.9);border:1px solid rgba(120,0,255,.3);border-radius:6px;padding:2px 5px;cursor:pointer;font-size:12px}
.react-opt:hover{background:rgba(124,58,237,.35)}
.msg .msg-time{font-size:9px;color:#555;margin-top:4px;text-align:right}
.msg.other{background:rgba(30,30,55,.8);border:1px solid rgba(120,0,255,.15);align-self:flex-start}
.msg.mine{background:rgba(124,58,237,.2);border:1px solid rgba(124,58,237,.3);align-self:flex-end}
.msg .ping{background:rgba(124,58,237,.3);color:#c4b5fd;padding:1px 4px;border-radius:3px;font-weight:bold;cursor:pointer}
.msg .ping.self{background:rgba(255,100,100,.3);color:#fca5a5}
.msg .ping.everyone{background:rgba(251,191,36,.3);color:#fde68a}
.msg .ch-shout{background:rgba(6,182,212,.22);border:1px solid rgba(6,182,212,.35);color:#67e8f9;padding:1px 5px;border-radius:4px;font-weight:bold;cursor:pointer;transition:background .15s}
.msg .ch-shout:hover{background:rgba(6,182,212,.4)}
.msg .chat-link{color:#38bdf8;text-decoration:underline;word-break:break-all}
.msg .chat-link:hover{color:#7dd3fc}

.typing-bar{min-height:18px;padding:2px 16px;font-size:10px;color:#94a3b8;background:rgba(15,15,25,.9)}
.reply-banner{display:none;align-items:center;justify-content:space-between;padding:6px 14px;background:rgba(124,58,237,.18);border-top:1px solid rgba(120,0,255,.25);font-size:11px;color:#d8b4fe}
.reply-banner.show{display:flex}
.reply-banner button{background:none;border:none;color:#aaa;cursor:pointer;font-size:14px}

.chat-autocomplete{position:absolute;bottom:62px;left:16px;right:16px;max-width:340px;background:rgba(18,18,32,.98);border:1px solid rgba(120,0,255,.4);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.5);display:none;z-index:20;max-height:180px;overflow-y:auto}
.chat-autocomplete.show{display:block}
.ac-item{padding:8px 12px;font-size:12px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;color:#ccc}
.ac-item:hover,.ac-item.active{background:rgba(124,58,237,.28);color:#fff}

.chat-input-row{display:flex;gap:8px;padding:12px 16px;border-top:1px solid rgba(120,0,255,.15);background:rgba(15,15,25,.95)}
.chat-input-row input{flex:1;padding:10px 14px;background:rgba(30,30,50,.6);border:1px solid rgba(120,0,255,.2);border-radius:8px;color:#e0e0e0;font-family:inherit;font-size:13px;outline:none}
.chat-input-row input:focus{border-color:rgba(120,0,255,.6)}
.chat-input-row input::placeholder{color:#555}
.chat-input-row input:disabled{opacity:.5;cursor:not-allowed}
.icon-send-btn{width:42px;height:40px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#7c3aed,#4f46e5);border:none;border-radius:8px;color:#fff;cursor:pointer;transition:all .2s;flex-shrink:0}
.icon-send-btn:hover:not(:disabled){box-shadow:0 4px 14px rgba(124,58,237,.45);transform:translateY(-1px)}
.icon-send-btn:disabled{opacity:.45;cursor:not-allowed}
.icon-send-btn svg{width:17px;height:17px}
.icon-send-btn.ai{background:linear-gradient(135deg,#06b6d4,#4f46e5)}
.icon-send-btn.ai:hover:not(:disabled){box-shadow:0 4px 14px rgba(6,182,212,.45)}

.chat-members{width:215px;border-left:1px solid rgba(120,0,255,.15);background:rgba(15,15,25,.95);overflow-y:auto;padding:10px 8px;flex-shrink:0;display:flex;flex-direction:column}
.chat-members::-webkit-scrollbar{width:4px}
.chat-members::-webkit-scrollbar-thumb{background:rgba(120,0,255,.25);border-radius:2px}
.chat-members.collapsed{display:none}
.member-search-inp{width:100%;padding:6px 9px;background:rgba(30,30,50,.65);border:1px solid rgba(120,0,255,.2);border-radius:6px;color:#e0e0e0;font-family:inherit;font-size:11px;outline:none;margin-bottom:6px}
.members-group-title{font-size:10px;color:#666;padding:8px 8px 4px;letter-spacing:1px;text-transform:uppercase}
.member-item{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;cursor:pointer;transition:background .15s}
.member-item:hover{background:rgba(124,58,237,.15)}
.member-item.offline{opacity:.55}
.member-av{width:26px;height:26px;border-radius:7px;background:linear-gradient(135deg,#7c3aed,#4f46e5);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:bold;color:#fff;position:relative;flex-shrink:0}
.member-av img{width:100%;height:100%;object-fit:cover;border-radius:7px}
.member-status-dot{position:absolute;bottom:-1px;right:-1px;width:8px;height:8px;border-radius:50%;border:1.5px solid #0f0f19}
.member-status-dot.on{background:#22c55e}
.member-status-dot.idle{background:#f59e0b}
.member-status-dot.dnd{background:#ef4444}
.member-status-dot.off{background:#64748b}
.member-meta{flex:1;min-width:0}
.member-name{font-size:12px;color:#ddd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.member-role{font-size:9px;text-transform:uppercase;color:#666}
.member-role.owner{color:#ff6b6b}
.member-role.mod{color:#a855f7}

@media(max-width:760px){
  .chat-sidebar{width:150px}
  .chat-members{position:absolute;right:0;top:45px;bottom:0;z-index:30}
}

.ai-panel{position:absolute;inset:0;display:flex;z-index:62;opacity:0;pointer-events:none;transition:opacity .3s ease;background:rgba(10,10,18,.98)}
.ai-panel.active{opacity:1;pointer-events:all}
.ai-sidebar{width:220px;border-right:1px solid rgba(6,182,212,.2);background:rgba(14,15,24,.96);display:flex;flex-direction:column;padding:10px;gap:8px;flex-shrink:0}
.ai-new-btn{padding:9px 12px;background:rgba(6,182,212,.15);border:1px solid rgba(6,182,212,.35);border-radius:8px;color:#67e8f9;font-family:inherit;font-size:12px;font-weight:bold;cursor:pointer;transition:all .2s}
.ai-new-btn:hover{background:rgba(6,182,212,.28);color:#fff}
.ai-chat-list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:4px}
.ai-chat-list::-webkit-scrollbar{width:4px}
.ai-chat-list::-webkit-scrollbar-thumb{background:rgba(6,182,212,.25);border-radius:2px}
.ai-chat-item{display:flex;align-items:center;gap:6px;padding:8px 10px;border-radius:8px;cursor:pointer;font-size:12px;color:#888;transition:all .15s;border:1px solid transparent}
.ai-chat-item:hover{background:rgba(6,182,212,.1);color:#ddd}
.ai-chat-item.active{background:rgba(6,182,212,.18);border-color:rgba(6,182,212,.35);color:#fff}
.ai-chat-title{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ai-chat-btn{opacity:0;background:none;border:none;color:#888;cursor:pointer;font-size:12px;padding:0 3px}
.ai-chat-item:hover .ai-chat-btn{opacity:1}
.ai-chat-btn.del:hover{color:#ff6b6b}
.ai-main{flex:1;display:flex;flex-direction:column;min-width:0}
.ai-header{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;border-bottom:1px solid rgba(6,182,212,.3);background:rgba(15,15,25,.95);gap:8px;flex-wrap:wrap}
.ai-header h3{font-size:14px;color:#06b6d4;letter-spacing:1px}
.ai-controls{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.ai-select{background:rgba(30,30,50,.85);border:1px solid rgba(6,182,212,.35);border-radius:6px;color:#06b6d4;font-family:inherit;font-size:11px;padding:5px 8px;outline:none;cursor:pointer}
.ai-messages{flex:1;overflow-y:auto;padding:20px;display:flex;flex-direction:column;gap:12px}
.ai-messages::-webkit-scrollbar{width:6px}
.ai-messages::-webkit-scrollbar-thumb{background:rgba(6,182,212,.3);border-radius:3px}
.ai-msg{max-width:82%;padding:12px 16px;border-radius:12px;font-size:13px;line-height:1.6;word-wrap:break-word}
.ai-msg.user{background:rgba(124,58,237,.2);border:1px solid rgba(124,58,237,.3);align-self:flex-end;white-space:pre-wrap}
.ai-msg.assistant{background:rgba(6,182,212,.1);border:1px solid rgba(6,182,212,.25);align-self:flex-start}
.ai-msg .ai-sender{font-size:10px;margin-bottom:4px;opacity:.65}
.ai-msg.assistant .ai-sender{color:#06b6d4}
.ai-msg.user .ai-sender{color:#a855f7}
.ai-msg-img{max-width:220px;border-radius:8px;margin-top:6px;display:block}
.ai-content strong{color:#fff;font-weight:700}
.ai-content em{font-style:italic;color:#cbd5e1}
.ai-content code{background:rgba(0,0,0,.45);padding:1px 5px;border-radius:4px;color:#67e8f9;font-size:12px}
.ai-content pre{position:relative;background:rgba(5,5,12,.85);border:1px solid rgba(6,182,212,.25);border-radius:8px;padding:24px 12px 10px;overflow-x:auto;margin:8px 0}
.ai-content pre code{background:none;padding:0;color:#e2e8f0}
.copy-code-btn{position:absolute;top:4px;right:6px;padding:2px 7px;background:rgba(6,182,212,.2);border:1px solid rgba(6,182,212,.4);border-radius:4px;color:#67e8f9;font-family:inherit;font-size:10px;cursor:pointer}
.copy-code-btn:hover{background:rgba(6,182,212,.4);color:#fff}
.ai-content ul,.ai-content ol{margin:6px 0 6px 20px}
.ai-content h1,.ai-content h2,.ai-content h3{color:#67e8f9;margin:8px 0 4px;font-size:14px}
.ai-content p{margin:4px 0}
.ai-content .math-block{margin:10px 0;padding:10px 12px;background:rgba(6,182,212,.06);border:1px solid rgba(6,182,212,.2);border-radius:8px;overflow-x:auto;text-align:center}
.ai-content .katex{font-size:1.06em;color:#f1f5f9}
.ai-content .katex-display{margin:0;overflow-x:auto;overflow-y:hidden}
.ai-ctx-bar{display:none;align-items:center;justify-content:space-between;padding:6px 14px;background:rgba(6,182,212,.12);border-top:1px solid rgba(6,182,212,.25);font-size:11px;color:#67e8f9}
.ai-ctx-bar.show{display:flex}
.ai-input-row{display:flex;gap:8px;padding:12px 16px;border-top:1px solid rgba(6,182,212,.2);background:rgba(15,15,25,.95);align-items:center}
.ai-input-row input[type="text"]{flex:1;padding:10px 14px;background:rgba(30,30,50,.6);border:1px solid rgba(6,182,212,.2);border-radius:8px;color:#e0e0e0;font-family:inherit;font-size:13px;outline:none}
.ai-input-row input:focus{border-color:rgba(6,182,212,.6)}
.ai-loading{font-size:11px;color:#06b6d4;padding:4px 0}
.ai-loading::after{content:'';animation:dots 1.5s infinite}
@keyframes dots{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
@media(max-width:680px){.ai-sidebar{width:140px}}

/* Console Games Library (Matches Screenshot Grid) */
.games-panel{position:absolute;inset:0;display:flex;flex-direction:column;z-index:63;opacity:0;pointer-events:none;transition:opacity .3s ease;background:rgba(10,12,20,.98)}
.games-panel.active{opacity:1;pointer-events:all}
.games-toolbar{display:flex;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid rgba(120,0,255,.2);background:rgba(15,16,28,.96);flex-wrap:wrap}
.games-search{flex:1;min-width:200px;padding:10px 14px;background:rgba(28,32,48,.8);border:1px solid rgba(120,0,255,.25);border-radius:10px;color:#e0e0e0;font-family:inherit;font-size:13px;outline:none}
.games-search:focus{border-color:rgba(168,85,247,.7)}
.games-filter{padding:10px 12px;background:rgba(28,32,48,.8);border:1px solid rgba(120,0,255,.25);border-radius:10px;color:#e0e0e0;font-family:inherit;font-size:12px;outline:none;cursor:pointer}
.games-count{font-size:12px;color:#888;white-space:nowrap}
.games-tabs{display:flex;gap:6px;flex-wrap:wrap}
.games-tab{padding:7px 12px;border-radius:8px;background:rgba(30,30,50,.6);border:1px solid rgba(120,0,255,.2);color:#999;font-family:inherit;font-size:11px;cursor:pointer}
.games-tab.active{background:rgba(124,58,237,.3);border-color:#a855f7;color:#fff}
.games-body{flex:1;overflow-y:auto;padding:20px;display:flex;flex-direction:column}
.games-body::-webkit-scrollbar{width:6px}
.games-body::-webkit-scrollbar-thumb{background:rgba(120,0,255,.3);border-radius:3px}
.games-pane{display:none;flex:1;flex-direction:column}
.games-pane.active{display:flex}
.games-section-hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
.games-section-hdr h3{font-size:18px;color:#fff;font-family:system-ui,-apple-system,sans-serif}
.games-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:18px}
.g-card{cursor:pointer;transition:transform .2s ease}
.g-card:hover{transform:translateY(-4px)}
.g-thumb{width:100%;aspect-ratio:16/10;border-radius:12px;overflow:hidden;background:linear-gradient(135deg,#1e1b4b,#0f172a);border:1px solid rgba(120,0,255,.22);display:flex;align-items:center;justify-content:center;margin-bottom:8px;position:relative}
.g-card:hover .g-thumb{border-color:#a855f7;box-shadow:0 8px 24px rgba(124,58,237,.28)}
.g-thumb img{width:100%;height:100%;object-fit:cover;image-rendering:pixelated}
.g-thumb-fallback{font-size:13px;font-weight:bold;color:#c4b5fd;padding:10px;text-align:center}
.g-title{font-family:system-ui,-apple-system,sans-serif;font-size:14px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.g-sub{font-family:system-ui,-apple-system,sans-serif;font-size:12px;color:#8892b0;margin-top:2px}
.emu-player-view{display:none;flex-direction:column;flex:1;min-height:420px}
.emu-player-view.active{display:flex}
.emu-player-bar{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px}
.emu-controls{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
.emu-controls select{padding:8px 10px;background:rgba(30,30,50,.85);border:1px solid rgba(120,0,255,.35);border-radius:6px;color:#e0e0e0;font-family:inherit;font-size:12px;outline:none}
.emu-drop{border:2px dashed rgba(120,0,255,.4);border-radius:12px;padding:24px;text-align:center;color:#aaa;font-size:12px;cursor:pointer;margin-bottom:12px;transition:all .2s}
.emu-drop:hover{border-color:#a855f7;background:rgba(124,58,237,.1)}
.emu-stage{flex:1;min-height:380px;background:#000;border:1px solid rgba(120,0,255,.3);border-radius:10px;overflow:hidden;position:relative}
.emu-stage iframe{width:100%;height:100%;border:none}
.offline-game-wrap{display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:8px}
.offline-canvas{background:#090912;border:2px solid #7c3aed;border-radius:8px}
.grid-2048{display:grid;grid-template-columns:repeat(4,68px);gap:8px;background:#1e1b2e;padding:10px;border-radius:10px;border:1px solid rgba(120,0,255,.35)}
.cell-2048{width:68px;height:68px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:bold;background:rgba(255,255,255,.06);color:#fff}

.staff-panel{position:absolute;inset:0;display:flex;flex-direction:column;z-index:65;opacity:0;pointer-events:none;transition:opacity .3s ease;background:rgba(10,10,18,.98)}
.staff-panel.active{opacity:1;pointer-events:all}
.staff-header{display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid rgba(255,80,80,.3);background:rgba(15,15,25,.95)}
.staff-header h3{font-size:14px;color:#ff6b6b;letter-spacing:1px}
.staff-body{flex:1;overflow-y:auto;padding:20px;display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:18px;align-content:start}
.staff-section{background:rgba(18,18,32,.85);border:1px solid rgba(120,0,255,.2);border-radius:12px;padding:14px}
.staff-section h4{font-size:12px;color:#a855f7;margin-bottom:10px;letter-spacing:1px}
.staff-row{display:flex;gap:8px;margin-bottom:8px;align-items:center}
.staff-row input,.staff-row select{flex:1;padding:8px 10px;background:rgba(30,30,50,.6);border:1px solid rgba(120,0,255,.2);border-radius:6px;color:#e0e0e0;font-family:inherit;font-size:12px;outline:none}
.staff-row button{padding:8px 12px;border:none;border-radius:6px;font-family:inherit;font-size:11px;font-weight:bold;cursor:pointer;transition:all .2s}
.staff-row button.danger{background:rgba(255,80,80,.2);color:#ff6b6b;border:1px solid rgba(255,80,80,.3)}
.staff-row button.success{background:rgba(50,200,100,.2);color:#6ee7a0;border:1px solid rgba(50,200,100,.3)}
.staff-row button.warn{background:rgba(255,180,50,.2);color:#fbbf24;border:1px solid rgba(255,180,50,.3)}
.staff-status{font-size:11px;color:#888;margin-top:4px}
.staff-list{max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:6px}
.staff-list-item{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;background:rgba(30,30,50,.5);border-radius:6px;font-size:11px}

.announce-banner{position:fixed;top:0;left:0;right:0;padding:12px 20px;background:linear-gradient(135deg,rgba(124,58,237,.95),rgba(79,70,229,.95));border-bottom:1px solid rgba(120,0,255,.5);color:#fff;font-size:13px;font-weight:bold;text-align:center;z-index:10000;transform:translateY(-100%);transition:transform .5s cubic-bezier(.4,0,.2,1);letter-spacing:1px}
.announce-banner.show{transform:translateY(0)}
.announce-banner .announce-label{font-size:10px;opacity:.7;margin-bottom:3px;letter-spacing:2px;text-transform:uppercase;display:flex;align-items:center;justify-content:center;gap:4px}
.announce-banner .announce-label svg{width:12px;height:12px}

.frame-wrap{position:absolute;inset:0;overflow:hidden;opacity:0;transform:scale(.98);transition:opacity .4s ease,transform .4s cubic-bezier(.4,0,.2,1);pointer-events:none}
.frame-wrap iframe{position:absolute;inset:0;width:100%;height:100%;border:none;background:#fff;display:none}
.frame-wrap iframe.active{display:block}
.frame-wrap.visible{opacity:1;transform:scale(1);pointer-events:all}

.loader{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,10,15,.85);backdrop-filter:blur(4px);z-index:30;opacity:0;pointer-events:none;transition:opacity .3s ease}
.loader.active{opacity:1;pointer-events:all}
.pixels{display:grid;grid-template-columns:repeat(3,14px);gap:6px}
.pixels span{width:14px;height:14px;background:#7c3aed;border-radius:2px;animation:pixelBounce 1s ease-in-out infinite}
.pixels span:nth-child(1){animation-delay:0s}.pixels span:nth-child(2){animation-delay:.1s}.pixels span:nth-child(3){animation-delay:.2s}.pixels span:nth-child(4){animation-delay:.3s}.pixels span:nth-child(5){animation-delay:.4s}.pixels span:nth-child(6){animation-delay:.5s}.pixels span:nth-child(7){animation-delay:.6s}.pixels span:nth-child(8){animation-delay:.7s}.pixels span:nth-child(9){animation-delay:.8s}
@keyframes pixelBounce{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.3);opacity:.2}}

.toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%) translateY(80px);padding:10px 24px;background:rgba(15,15,25,.95);border:1px solid rgba(120,0,255,.4);border-radius:8px;font-size:12px;z-index:10001;transition:transform .4s cubic-bezier(.4,0,.2,1);white-space:nowrap}
.toast.show{transform:translateX(-50%) translateY(0)}
.hidden-input{display:none}

.profile-card-top{display:flex;align-items:center;gap:14px;margin-bottom:16px}
.profile-card-av{width:64px;height:64px;border-radius:14px;background:linear-gradient(135deg,#7c3aed,#4f46e5);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:bold;color:#fff;overflow:hidden;flex-shrink:0}
.profile-card-av img{width:100%;height:100%;object-fit:cover}
.profile-card-bio{background:rgba(30,30,50,.5);border:1px solid rgba(120,0,255,.15);border-radius:8px;padding:10px 12px;font-size:12px;color:#ccc;margin-bottom:14px;min-height:44px;white-space:pre-wrap}
</style>
</head>
<body>
<div class="announce-banner" id="announceBanner">
<div class="announce-label"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg> Announcement</div>
<div id="announceText"></div>
</div>

<div class="auth-overlay" id="authOverlay">
<div class="auth-box">
<h2>&#9619;&#9618;&#9617; PIXELATED</h2>
<p id="authSubtitle">Sign in to continue</p>
<div class="auth-error" id="authError"></div>
<div class="auth-avatar-upload" id="avatarUploadRow" style="display:none">
<div class="auth-avatar-preview" id="authAvatarPreview"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></div>
<span>Click to upload avatar</span>
<input type="file" id="authAvatarInput" accept="image/*" class="hidden-input">
</div>
<input type="text" id="authName" placeholder="Username (letters, numbers, _ . -)" autocomplete="off" style="display:none">
<input type="email" id="authEmail" placeholder="Email" autocomplete="off">
<input type="password" id="authPass" placeholder="Password" autocomplete="off">
<button class="auth-btn" id="authBtn">SIGN IN</button>
<div class="auth-toggle"><span id="authToggleText">No account?</span> <a id="authToggleLink">Create one</a></div>
<div class="auth-cancel" id="authCancel">&larr; Cancel</div>
</div>
</div>

<div class="modal-overlay" id="settingsModal">
<div class="modal-box wide">
<div class="modal-header">
<h2>SETTINGS</h2>
<button class="modal-close" id="closeSettingsBtn">&times;</button>
</div>
<div class="settings-tabs">
<button class="settings-tab active" data-stab="tabview">Appearance</button>
<button class="settings-tab" data-stab="quickkey">Quick Switch</button>
<button class="settings-tab" data-stab="network">Search &amp; Net</button>
<button class="settings-tab" data-stab="profile">Profile</button>
</div>

<div class="settings-pane active" id="stab-tabview">
<span class="field-label">Tab Presets</span>
<div class="preset-grid" id="tabPresets">
<button class="secondary-btn" data-title="Pixelated" data-icon="data:,">Default</button>
<button class="secondary-btn" data-title="Google" data-icon="https://www.google.com/favicon.ico">Google</button>
<button class="secondary-btn" data-title="My Drive - Google Drive" data-icon="https://ssl.gstatic.com/docs/doclist/images/drive_2022q3_32dp.png">Google Drive</button>
<button class="secondary-btn" data-title="Home - Classroom" data-icon="https://ssl.gstatic.com/classroom/favicon.png">Classroom</button>
<button class="secondary-btn" data-title="Dashboard" data-icon="https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico">Canvas</button>
<button class="secondary-btn" data-title="Clever | Portal" data-icon="https://assets.clever.com/launchpad/favicon.ico">Clever</button>
<button class="secondary-btn" data-title="Wikipedia" data-icon="https://en.wikipedia.org/static/favicon/wikipedia.ico">Wikipedia</button>
</div>
<span class="field-label">Custom Tab Title</span>
<input type="text" id="tabTitleInput" placeholder="e.g. Google Docs">
<span class="field-label">Custom Favicon URL</span>
<input type="text" id="tabIconInput" placeholder="https://example.com/favicon.ico">
<div class="btn-row">
<button class="primary-btn" id="applyTabViewBtn">APPLY APPEARANCE</button>
<button class="secondary-btn" id="resetTabViewBtn">RESET</button>
</div>
<span class="field-label">Window Mode</span>
<p class="modal-sub" style="margin-bottom:8px">Opens workspace in a clean detached browser window.</p>
<button class="secondary-btn" id="openDetachedBtn" style="width:100%">OPEN IN ISOLATED WINDOW</button>
</div>

<div class="settings-pane" id="stab-quickkey">
<label class="checkbox-row"><input type="checkbox" id="quickEnabledCheck"> Enable Quick Switch Key</label>
<span class="field-label">Hotkey</span>
<div class="btn-row" style="margin-top:0">
<input type="text" id="quickKeyDisplay" readonly style="margin-bottom:0;cursor:pointer" value="Escape">
<button class="secondary-btn" id="recordQuickBtn" style="white-space:nowrap">RECORD KEY</button>
</div>
<label class="checkbox-row"><input type="checkbox" id="quickDoubleTapCheck"> Require double-tap to trigger</label>
<span class="field-label">Destination URL</span>
<input type="text" id="quickUrlInput" placeholder="https://classroom.google.com">
<div class="preset-grid" id="quickPresets">
<button class="secondary-btn" data-url="https://classroom.google.com">Classroom</button>
<button class="secondary-btn" data-url="https://drive.google.com">Google Drive</button>
<button class="secondary-btn" data-url="https://docs.google.com">Google Docs</button>
<button class="secondary-btn" data-url="https://www.khanacademy.org">Khan Academy</button>
</div>
<button class="primary-btn" id="saveQuickBtn">SAVE HOTKEY SETTINGS</button>
</div>

<div class="settings-pane" id="stab-network">
<label class="checkbox-row"><input type="checkbox" id="adblockCheck" checked> Enable Built-In Ad &amp; Tracker Blocker</label>
<span class="field-label">Default Search Engine</span>
<select id="searchEngineSelect">
<option value="smart">Smart Search (Built-in Aggregator)</option>
<option value="https://www.bing.com/search?q=">Bing</option>
<option value="https://en.wikipedia.org/w/index.php?search=">Wikipedia</option>
<option value="https://search.brave.com/search?q=">Brave Search</option>
<option value="https://www.startpage.com/do/search?q=">Startpage</option>
<option value="https://html.duckduckgo.com/html/?q=">DuckDuckGo HTML</option>
<option value="https://www.google.com/search?q=">Google</option>
</select>
<span class="field-label">Connection Mode</span>
<select id="transportModeSelect">
<option value="auto">Auto (Optimal per host)</option>
<option value="ws">Socket Tunnel (Dedicated host)</option>
<option value="http">Standard HTTP Sync</option>
</select>
<p class="modal-sub" id="activeTransportLabel" style="margin-bottom:12px">Active mode: detecting...</p>
<button class="primary-btn" id="saveNetworkBtn">SAVE NETWORK SETTINGS</button>
</div>

<div class="settings-pane" id="stab-profile">
<div id="settingsProfileSignedOut" style="display:none">
<p class="modal-sub">Sign in to customize your avatar, status, and bio.</p>
<button class="primary-btn" id="settingsSignInBtn">SIGN IN / CREATE ACCOUNT</button>
</div>
<div id="settingsProfileSignedIn">
<div class="auth-avatar-upload">
<div class="auth-avatar-preview" id="settingsAvatarPreview">?</div>
<div style="display:flex;flex-direction:column;gap:6px">
<button class="secondary-btn" id="settingsChangeAvatarBtn">CHANGE AVATAR</button>
<button class="danger-btn" id="settingsRemoveAvatarBtn">REMOVE</button>
</div>
<input type="file" id="settingsAvatarInput" accept="image/*" class="hidden-input">
</div>
<span class="field-label">Online Status</span>
<select id="settingsStatusSelect">
<option value="online">Online</option>
<option value="idle">Idle</option>
<option value="dnd">Do Not Disturb</option>
<option value="invisible">Invisible</option>
</select>
<span class="field-label">Username <span id="usernameLockNote" style="color:#777;font-size:10px;text-transform:none"></span></span>
<input type="text" id="settingsUsernameInput" maxlength="24" placeholder="Username">
<span class="field-label">Bio / Status</span>
<textarea id="settingsBioInput" rows="3" maxlength="200" placeholder="Write something about yourself..."></textarea>
<div class="btn-row">
<button class="primary-btn" id="saveProfileBtn">SAVE PROFILE</button>
<button class="danger-btn" id="settingsSignOutBtn">SIGN OUT</button>
</div>
</div>
</div>
</div>
</div>

<div class="modal-overlay" id="profileModal">
<div class="modal-box">
<div class="modal-header">
<h2>USER PROFILE</h2>
<button class="modal-close" id="closeProfileModalBtn">&times;</button>
</div>
<div class="profile-card-top">
<div class="profile-card-av" id="pmAvatar">?</div>
<div>
<div style="font-size:16px;font-weight:bold;color:#fff;display:flex;align-items:center;gap:6px" id="pmName">User</div>
<div style="font-size:11px;margin-top:3px" id="pmStatus">Offline</div>
</div>
</div>
<div class="profile-card-bio" id="pmBio">No bio set.</div>
<div class="btn-row" id="pmActions"></div>
</div>
</div>

<div class="modal-overlay" id="dmPickerModal">
<div class="modal-box">
<div class="modal-header">
<h2>START DIRECT MESSAGE</h2>
<button class="modal-close" id="closeDmPickerBtn">&times;</button>
</div>
<input type="text" id="dmPickerSearch" placeholder="Search username..." autocomplete="off">
<div id="dmPickerList" style="max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:6px"></div>
</div>
</div>

<div class="modal-overlay" id="shareTabModal">
<div class="modal-box">
<div class="modal-header">
<h2>SHARE TAB TO CHAT</h2>
<button class="modal-close" id="closeShareModalBtn">&times;</button>
</div>
<p class="modal-sub" id="shareTabPreview"></p>
<span class="field-label">Choose Channel</span>
<select id="shareChannelSelect"></select>
<input type="text" id="shareCommentInput" placeholder="Optional message..." maxlength="200">
<button class="primary-btn" id="confirmShareBtn">SHARE NOW</button>
</div>
</div>

<div class="tab-bar" id="tabBar"><div class="tab-add" id="tabAdd" title="New tab">+</div></div>
<div class="bar">
<span class="logo" id="logoBtn">&#9619;&#9618;&#9617; Pixelated</span>
<button class="btn-ghost" id="backBtn" title="Back">&larr;</button>
<div class="bar-input"><input type="text" id="barInput" placeholder="Search the web or enter URL" autocomplete="off"></div>
<button class="btn-ghost" id="shareTabBtn" title="Share current tab to Chat">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
</button>
<button class="btn-settings" id="settingsBtn" title="Settings">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
SETTINGS
</button>
</div>

<div class="content">
<div class="newtab" id="newtab">
<div class="clock" id="homeClock">&#9619;&#9618;&#9617; Pixelated</div>
<div class="date" id="taglineEl">welcome to the workspace</div>
<div class="search-box"><input type="text" id="homeInput" placeholder="Search the web or enter URL" autocomplete="off"></div>
<div class="tiles">
<div class="tile" id="chatTile"><span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span>Chat</div>
<div class="tile" id="aiTile"><span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="8" cy="13" r="1.5" fill="currentColor" stroke="none"/><circle cx="16" cy="13" r="1.5" fill="currentColor" stroke="none"/><path d="M12 7V4"/><circle cx="12" cy="3" r="1.5"/></svg></span>Pixel AI</div>
<div class="tile" id="gamesTile"><span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4"/><circle cx="15" cy="11" r="1" fill="currentColor"/><circle cx="17" cy="13" r="1" fill="currentColor"/></svg></span>Games</div>
<div class="tile hidden" id="manageTile"><span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></span>Staff</div>
</div>

<div class="home-userbar" id="homeUserBar">
<div class="hub-avatar" id="hubAvatar"><span id="hubAvatarText">?</span><span class="hub-dot guest" id="hubDot"></span></div>
<div class="hub-info" id="hubInfo">
<div class="hub-name" id="hubName">Guest</div>
<div class="hub-role" id="hubRole">not signed in</div>
</div>
<div class="hub-actions" id="hubActions">
<button class="hub-btn" id="hubActionBtn">SIGN IN</button>
</div>
</div>
</div>

<div class="search-panel" id="searchPanel">
<div class="search-container" id="searchContainer"></div>
</div>

<div class="chat-panel" id="chatPanel">
<div class="chat-sidebar">
<div class="chat-sidebar-scroll">
<h4>Official</h4>
<div class="channel" data-ch="announcements"><span class="ch-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg></span><span class="ch-label"># announcements</span><span class="ping-badge" style="display:none"></span></div>
<div class="channel" data-ch="links"><span class="ch-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13.544 10.456a4.368 4.368 0 0 0-6.176 0l-3.089 3.088a4.367 4.367 0 1 0 6.177 6.177L12 18.177"/><path d="M10.456 13.544a4.368 4.368 0 0 0 6.176 0l3.089-3.088a4.367 4.367 0 1 0-6.177-6.177L12 5.823"/></svg></span><span class="ch-label"># links</span><span class="ping-badge" style="display:none"></span></div>
<h4>Chat</h4>
<div class="channel active" data-ch="general"><span class="ch-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="ch-label"># general</span><span class="ping-badge" style="display:none"></span></div>
<div class="channel" data-ch="offtopic"><span class="ch-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="ch-label"># offtopic</span><span class="ping-badge" style="display:none"></span></div>
<div class="channel" data-ch="tech-talk"><span class="ch-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="ch-label"># tech-talk</span><span class="ping-badge" style="display:none"></span></div>
<div class="channel" data-ch="help"><span class="ch-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="ch-label"># help</span><span class="ping-badge" style="display:none"></span></div>
<div class="channel" data-ch="showcase"><span class="ch-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="ch-label"># showcase</span><span class="ping-badge" style="display:none"></span></div>
<div class="channel" data-ch="random"><span class="ch-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="ch-label"># random</span><span class="ping-badge" style="display:none"></span></div>
<h4>Direct Messages <button class="dm-add-btn" id="openDmPickerBtn" title="New DM">+</button></h4>
<div id="dmList"></div>
</div>
<div class="chat-profile">
<div class="avatar" id="profileAvatar" title="View/Edit Profile"><span id="profileAvatarText">?</span></div>
<div class="profile-info" id="profileInfoBtn">
<div class="profile-name" id="profileName">User</div>
<div class="profile-role user" id="profileRole">user</div>
</div>
<span class="signout-btn" id="signoutBtn">out</span>
</div>
</div>

<div class="chat-main">
<div class="chat-header">
<h3 id="chatChannelName">#general</h3>
<button class="secondary-btn" id="toggleMembersBtn" title="Toggle Members List">Members</button>
</div>
<div class="chat-messages" id="chatMessages"></div>
<div class="typing-bar" id="typingBar"></div>
<div class="reply-banner" id="replyBanner">
<span id="replyBannerText">Replying...</span>
<button id="cancelReplyBtn">&times;</button>
</div>
<div class="chat-autocomplete" id="chatAutocomplete"></div>
<div class="chat-input-row">
<input type="text" id="chatInput" placeholder="Message #general... (use @user or #channel)" autocomplete="off" maxlength="1000">
<button class="icon-send-btn" id="chatSend" title="Send message" aria-label="Send message">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
</button>
</div>
</div>

<div class="chat-members" id="chatMembers">
<input type="text" class="member-search-inp" id="memberFilterInput" placeholder="Filter members...">
<div class="members-group-title" id="onlineCountTitle">ONLINE — 0</div>
<div id="onlineMembersList"></div>
<div class="members-group-title" id="offlineCountTitle">OFFLINE — 0</div>
<div id="offlineMembersList"></div>
</div>
</div>

<div class="ai-panel" id="aiPanel">
<div class="ai-sidebar">
<button class="ai-new-btn" id="aiNewChatBtn">+ New Chat</button>
<div class="ai-chat-list" id="aiChatList"></div>
</div>
<div class="ai-main">
<div class="ai-header">
<h3>PIXEL AI</h3>
<div class="ai-controls">
<button class="secondary-btn" id="aiAttachTabBtn" title="Attach open webpage text">Read Active Tab</button>
<button class="secondary-btn" id="aiRegenBtn" title="Regenerate last reply">Regenerate</button>
<select class="ai-select" id="aiPersonaSelect" title="AI Persona">
<option value="general">General</option>
<option value="tutor">Study Tutor</option>
<option value="coder">Coder</option>
<option value="concise">Concise</option>
</select>
<select class="ai-select" id="aiModelSelect" title="AI Model">
<option value="gpt-6-luna" selected>GPT-6 Luna</option>
<option value="gpt-6.2-sol">GPT-6.2 Sol</option>
<option value="gpt-6.3-astra">GPT-6.3 Astra</option>
</select>
</div>
</div>
<div class="ai-messages" id="aiMessages">
<div class="ai-msg assistant"><div class="ai-sender">PIXEL</div><div class="ai-content"><p>Hey! I'm Pixel AI. Paste screenshots (<code>Ctrl+V</code>), attach your active tab, or ask anything.</p></div></div>
</div>
<div class="ai-ctx-bar" id="aiCtxBar">
<span id="aiCtxLabel">Context attached</span>
<button class="secondary-btn" id="aiClearCtxBtn" style="padding:2px 8px">Clear</button>
</div>
<div class="ai-input-row">
<button class="secondary-btn" id="aiImgBtn" title="Upload image">&#128206;</button>
<input type="file" id="aiImgInput" accept="image/*" class="hidden-input">
<input type="text" id="aiInput" placeholder="Ask Pixel AI anything... (Ctrl+V to paste image)" autocomplete="off">
<button class="icon-send-btn ai" id="aiSend" title="Ask Pixel AI" aria-label="Ask Pixel AI">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
</button>
</div>
</div>
</div>

<!-- Console Library & Emulator Hub -->
<div class="games-panel" id="gamesPanel">
<div class="games-toolbar">
<input type="text" class="games-search" id="gamesSearchInput" placeholder="Search console games and genres..." autocomplete="off">
<select class="games-filter" id="gamesConsoleFilter">
<option value="all">All consoles</option>
<option value="nes">Nintendo NES</option>
<option value="snes">Super Nintendo</option>
<option value="n64">Nintendo 64</option>
<option value="gba">Game Boy Advance</option>
<option value="gb">Game Boy / Color</option>
<option value="segaMD">Sega Genesis</option>
</select>
<select class="games-filter" id="gamesSortSelect">
<option value="popular">Sort: Popularity</option>
<option value="az">Sort: A–Z</option>
<option value="za">Sort: Z–A</option>
<option value="console">Sort: Console</option>
<option value="genre">Sort: Genre</option>
</select>
<span class="games-count" id="gamesCountLabel">Loading...</span>
<div class="games-tabs">
<button class="games-tab active" data-gtab="library">Library</button>
<button class="games-tab" data-gtab="custom">Custom ROM</button>
<button class="games-tab" data-gtab="flash">Flash (.swf)</button>
<button class="games-tab" data-gtab="offline">Offline</button>
</div>
</div>
<div class="games-body">
<div class="games-pane active" id="gtab-library">
<div class="emu-player-view" id="libPlayerView">
<div class="emu-player-bar">
<button class="secondary-btn" id="libBackBtn">&larr; Back to Library</button>
<span id="libNowPlaying" style="font-size:13px;color:#c4b5fd;font-weight:bold"></span>
<div style="display:flex;gap:8px">
<button class="secondary-btn" id="libBoostBtn" title="Open in dedicated multi-threaded tab for faster N64 speed">Boost Tab (2x)</button>
<button class="secondary-btn" id="libFsBtn">Fullscreen</button>
</div>
</div>
<div class="emu-stage" id="libPlayerStage"></div>
</div>
<div id="libBrowseView">
<div class="games-section-hdr">
<h3 id="libSectionTitle">All Console Games</h3>
</div>
<div class="games-grid" id="gamesCatalogGrid"></div>
</div>
</div>

<div class="games-pane" id="gtab-custom">
<div class="emu-controls">
<select id="emuCoreSelect">
<option value="gba">Game Boy Advance (.gba)</option>
<option value="snes">Super Nintendo (.sfc / .smc)</option>
<option value="nes">Nintendo NES (.nes)</option>
<option value="gb">Game Boy / Color (.gb / .gbc)</option>
<option value="n64">Nintendo 64 (.n64 / .z64)</option>
<option value="nds">Nintendo DS (.nds)</option>
<option value="segaMD">Sega Genesis (.md / .bin)</option>
<option value="psx">PlayStation 1 (.bin / .chd)</option>
</select>
<button class="secondary-btn" id="emuPickBtn">CHOOSE ROM FILE</button>
<input type="file" id="emuFileInput" class="hidden-input" accept=".gba,.sfc,.smc,.nes,.gb,.gbc,.n64,.z64,.v64,.nds,.md,.bin,.gen,.zip,.chd,.iso">
</div>
<div class="emu-drop" id="emuDropZone">Drop your own ROM file here or click <strong>CHOOSE ROM FILE</strong> to boot locally.</div>
<div class="emu-stage" id="emuStage"></div>
</div>

<div class="games-pane" id="gtab-flash">
<div class="emu-controls">
<button class="secondary-btn" id="swfPickBtn">CHOOSE .SWF FILE</button>
<input type="file" id="swfFileInput" class="hidden-input" accept=".swf">
</div>
<div class="emu-stage" id="swfStage"></div>
</div>

<div class="games-pane" id="gtab-offline">
<div class="btn-row" style="justify-content:center">
<button class="secondary-btn" id="playSnakeBtn">Play Snake</button>
<button class="secondary-btn" id="play2048Btn">Play 2048</button>
</div>
<div class="offline-game-wrap" id="offlineGameStage"></div>
</div>
</div>
</div>

<div class="staff-panel" id="managePanel">
<div class="staff-header"><h3>STAFF PANEL</h3></div>
<div class="staff-body">
<div class="staff-section">
<h4>ANNOUNCE (Global)</h4>
<div class="staff-row"><input type="text" id="announceInput" placeholder="Announcement text..."><button class="warn" id="announceBtn">SEND</button></div>
<div class="staff-status" id="announceStatus"></div>
</div>
<div class="staff-section">
<h4>CHANNEL SLOWMODE</h4>
<div class="staff-row">
<select id="slowChSelect"></select>
<select id="slowSecSelect">
<option value="0">Off (0s)</option>
<option value="5">5s</option>
<option value="15">15s</option>
<option value="30">30s</option>
<option value="60">60s</option>
</select>
<button class="warn" id="setSlowBtn">SET</button>
</div>
<div class="staff-status" id="slowStatus"></div>
</div>
<div class="staff-section">
<h4>MODERATION ACTIONS</h4>
<div class="staff-row"><input type="text" id="banName" placeholder="Username to ban"><button class="danger" id="banBtn">BAN</button></div>
<div class="staff-row"><input type="text" id="muteName" placeholder="Username to mute"><button class="warn" id="muteBtn">MUTE</button></div>
<div class="staff-status" id="modActionStatus"></div>
</div>
<div class="staff-section" id="manageRoleSection" style="display:none">
<h4>SET ROLE (Owner only)</h4>
<div class="staff-row"><input type="text" id="roleName" placeholder="Username"><input type="text" id="roleVal" placeholder="role" style="max-width:90px"><button class="warn" id="roleBtn">SET</button></div>
<div class="staff-status" id="roleStatus"></div>
</div>
<div class="staff-section"><h4>BANNED USERS</h4><div class="staff-list" id="bannedList"></div></div>
<div class="staff-section"><h4>MUTED USERS</h4><div class="staff-list" id="mutedList"></div></div>
<div class="staff-section"><h4>REPORTS QUEUE</h4><div class="staff-list" id="reportsList"></div></div>
<div class="staff-section"><h4>AUDIT LOG</h4><div class="staff-list" id="auditLogList"></div></div>
</div>
</div>

<div class="frame-wrap" id="frameWrap">
<div class="loader" id="loader"><div class="pixels"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div></div>
</div>
</div>
<div class="toast" id="toast"></div>
<script type="module" src="/script1.js"></script>
<script type="module" src="/script2.js"></script>
</body>
</html>
```

---

### 3. Full updated `public/script1.js`

```js
import{initializeApp}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import{getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,signOut}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import{getFirestore,collection,doc,addDoc,getDoc,onSnapshot,query,orderBy,where,serverTimestamp,limit as fbLimit,setDoc,updateDoc,deleteDoc,getDocs,writeBatch,arrayUnion,arrayRemove}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import{
  CHANNELS,CH_TECH,ROLE_MOD,channelLabel,showToast,safeAvatarUrl,safeHttpUrl,validUsername,
  isModOrOwner,roleCssClass,escapeHtml,fileToDataUri,renderAvatarEl,updateHomeUserBar,
  openSettings,closeSettings,openChat,openAI,openManage,openEmbeddedTab,
  getTabs,setTabs,getActiveTabId,setActiveTabId,nextTabId,renderTabs,activateTab,registerCallbacks
}from"/script2.js";

const firebaseConfig={apiKey:"AIzaSyBhA-QbHGTeiea_LOcSFXWYzo1Mt0YSJh8",authDomain:"accountgame-af382.firebaseapp.com",projectId:"accountgame-af382",storageBucket:"accountgame-af382.firebasestorage.app",messagingSenderId:"1082208328031",appId:"1:1082208328031:web:fdf8e550933a83eab07eea",measurementId:"G-CN8REWHRN0"};
const app=initializeApp(firebaseConfig);
const auth=getAuth(app);
const db=getFirestore(app);
const REACTIONS=['👍','❤️','😂','🔥','💀','🎉'];

let isSignup=false,currentUser=null,currentUserRole='user',currentUserUsername='',currentUserAvatar='',currentUserBio='',currentUserStatus='online',currentUserMuted=false;
let chatUnsub=null,typingUnsub=null,metaUnsub=null,announceUnsub=null,usersUnsub=null,dmsUnsub=null,aiChatsUnsub=null,banUnsub=null,muteUnsub=null,selfUnsub=null,presenceTimer=null;
let bansListUnsub=null,mutesListUnsub=null,reportsUnsub=null,logsUnsub=null;
let pendingAction=null,activeChannel='general',activeDmId=null,activeDmPeerUid=null,authAvatarData='',settingsAvatarData='';
let processedMsgIds=new Set(),allUsersMap=new Map(),dmListData=[],channelSlowmodeSec=0,replyToMsg=null;
let aiHistory=[],activeAiChatId=null,aiChatsList=[],pendingAiImage='',pendingAiTabCtx=null;
let lastChatSentMs=0,lastTypingSentMs=0;
let pingCounts={general:0,offtopic:0,[CH_TECH]:0,help:0,showcase:0,random:0,links:0,announcements:0};

function getDmReadMap(){try{return JSON.parse(localStorage.getItem('pixel_dm_read')||'{}')}catch{return{}}}
function markDmRead(dmId){const m=getDmReadMap();m[dmId]=Date.now();localStorage.setItem('pixel_dm_read',JSON.stringify(m))}

function updateAllProfileUI(){
  const signedIn=!!currentUser;
  const av=document.getElementById('profileAvatar');
  av.textContent='';
  if(signedIn){
    renderAvatarEl(av,currentUserAvatar,currentUserUsername);
    document.getElementById('profileName').textContent=currentUserUsername||'User';
    const r=document.getElementById('profileRole');
    r.textContent=currentUserRole+(currentUserStatus!=='online'?' · '+currentUserStatus:'');
    r.className='profile-role '+roleCssClass(currentUserRole);
  }else{
    av.textContent='?';document.getElementById('profileName').textContent='User';
  }
  updateHomeUserBar({signedIn,username:currentUserUsername,role:currentUserRole,avatar:currentUserAvatar,status:currentUserStatus});
}

document.getElementById('settingsChangeAvatarBtn').addEventListener('click',()=>document.getElementById('settingsAvatarInput').click());
document.getElementById('settingsAvatarInput').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  settingsAvatarData=await fileToDataUri(f,96,0.68);
  renderAvatarEl(document.getElementById('settingsAvatarPreview'),settingsAvatarData,currentUserUsername);
  e.target.value='';
});
document.getElementById('settingsRemoveAvatarBtn').addEventListener('click',()=>{
  settingsAvatarData='';
  renderAvatarEl(document.getElementById('settingsAvatarPreview'),'',currentUserUsername);
});

async function saveUserProfile(){
  if(!currentUser)return;
  const canRename=isModOrOwner(currentUserRole);
  const newName=document.getElementById('settingsUsernameInput').value.trim();
  const newBio=document.getElementById('settingsBioInput').value.trim().slice(0,200);
  const newStatus=document.getElementById('settingsStatusSelect').value;
  if(canRename&&!validUsername(newName)){showToast('Username: 2-24 chars (letters, numbers, _ . -)');return}
  try{
    const updates={bio:newBio,statusMode:newStatus,avatar:safeAvatarUrl(settingsAvatarData),updatedAt:serverTimestamp()};
    if(canRename){
      const newLower=newName.toLowerCase(),oldLower=currentUserUsername.toLowerCase();
      if(newLower!==oldLower){
        const existing=await getDoc(doc(db,'usernames',newLower));
        if(existing.exists()&&existing.data().uid!==currentUser.uid){showToast('Username is already taken');return}
        await setDoc(doc(db,'usernames',newLower),{uid:currentUser.uid});
        if(oldLower){try{await deleteDoc(doc(db,'usernames',oldLower))}catch{}}
      }
      updates.username=newName;updates.usernameLower=newLower;currentUserUsername=newName;
    }
    await updateDoc(doc(db,'users',currentUser.uid),updates);
    currentUserBio=newBio;currentUserStatus=newStatus;currentUserAvatar=safeAvatarUrl(settingsAvatarData);
    updateAllProfileUI();showToast('Profile updated');
  }catch(err){showToast('Save failed: '+err.message)}
}

document.getElementById('profileAvatar').addEventListener('click',()=>{if(currentUser)openProfileModal(currentUser.uid)});
document.getElementById('profileInfoBtn').addEventListener('click',()=>{if(currentUser)openProfileModal(currentUser.uid)});
document.getElementById('signoutBtn').addEventListener('click',()=>signOut(auth));

/* Auth */
function showAuth(w){pendingAction=w;document.getElementById('authSubtitle').textContent='Sign in to use '+w;document.getElementById('authOverlay').classList.add('show');document.getElementById('authEmail').focus()}
function hideAuth(){document.getElementById('authOverlay').classList.remove('show');pendingAction=null}
document.getElementById('authCancel').addEventListener('click',hideAuth);
function toggleAuthMode(){isSignup=!isSignup;document.getElementById('authBtn').textContent=isSignup?'CREATE ACCOUNT':'SIGN IN';document.getElementById('authToggleText').textContent=isSignup?'Have an account?':'No account?';document.getElementById('authToggleLink').textContent=isSignup?'Sign in':'Create one';document.getElementById('authName').style.display=isSignup?'block':'none';document.getElementById('avatarUploadRow').style.display=isSignup?'flex':'none';document.getElementById('authError').textContent=''}
document.getElementById('authToggleLink').addEventListener('click',toggleAuthMode);
document.getElementById('authAvatarPreview').addEventListener('click',()=>document.getElementById('authAvatarInput').click());
document.getElementById('authAvatarInput').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  authAvatarData=await fileToDataUri(f,96,0.68);
  renderAvatarEl(document.getElementById('authAvatarPreview'),authAvatarData,'?');
  e.target.value='';
});

async function handleAuth(){
  const n=document.getElementById('authName').value.trim(),e=document.getElementById('authEmail').value.trim(),p=document.getElementById('authPass').value.trim(),err=document.getElementById('authError');
  err.textContent='';
  if(isSignup&&!validUsername(n)){err.textContent='Username must be 2-24 chars (letters, numbers, _ . -)';return}
  if(!e||!p){err.textContent='Fill in all fields';return}
  try{
    if(isSignup){
      const lower=n.toLowerCase(),taken=await getDoc(doc(db,'usernames',lower));
      if(taken.exists()){err.textContent='Username already taken';return}
      const c=await createUserWithEmailAndPassword(auth,e,p);
      await setDoc(doc(db,'usernames',lower),{uid:c.user.uid});
      await setDoc(doc(db,'users',c.user.uid),{
        username:n,usernameLower:lower,role:'user',bio:'',statusMode:'online',
        avatar:safeAvatarUrl(authAvatarData),online:true,lastSeen:serverTimestamp(),createdAt:serverTimestamp()
      });
      currentUserUsername=n;currentUserRole='user';currentUserStatus='online';currentUserAvatar=safeAvatarUrl(authAvatarData);currentUserBio='';
    }else{
      await signInWithEmailAndPassword(auth,e,p);
    }
  }catch(ex){
    err.textContent=(ex.code||ex.message||'auth error').replace('auth/','').replace(/([A-Z])/g,' $1').toLowerCase();
  }
}
document.getElementById('authBtn').addEventListener('click',handleAuth);
document.getElementById('authPass').addEventListener('keydown',e=>{if(e.key==='Enter')handleAuth()});
document.getElementById('authEmail').addEventListener('keydown',e=>{if(e.key==='Enter')document.getElementById('authPass').focus()});

/* Presence & Auth Listener */
function isUserOnline(u){
  if(!u||u.online===false||u.statusMode==='invisible')return false;
  const ms=u.lastSeen?.toMillis?u.lastSeen.toMillis():0;
  return ms>0&&(Date.now()-ms)<90_000;
}
async function pingPresence(online=true){if(currentUser){try{await updateDoc(doc(db,'users',currentUser.uid),{online,lastSeen:serverTimestamp()})}catch{}}}
window.addEventListener('beforeunload',()=>{if(currentUser)pingPresence(false)});

function stopRealtimeListeners(){
  [chatUnsub,typingUnsub,metaUnsub,announceUnsub,usersUnsub,dmsUnsub,aiChatsUnsub,banUnsub,muteUnsub,selfUnsub,bansListUnsub,mutesListUnsub,reportsUnsub,logsUnsub].forEach(fn=>{if(fn)fn()});
  chatUnsub=typingUnsub=metaUnsub=announceUnsub=usersUnsub=dmsUnsub=aiChatsUnsub=banUnsub=muteUnsub=selfUnsub=bansListUnsub=mutesListUnsub=reportsUnsub=logsUnsub=null;
  if(presenceTimer){clearInterval(presenceTimer);presenceTimer=null}
}

onAuthStateChanged(auth,async user=>{
  stopRealtimeListeners();
  currentUser=user;
  if(user){
    const bs=await getDoc(doc(db,'bans',user.uid));
    if(bs.exists()){showToast('You are banned.');signOut(auth);return}
    const us=await getDoc(doc(db,'users',user.uid));
    if(us.exists()){
      const d=us.data();
      currentUserRole=d.role||'user';currentUserUsername=d.username||'User';
      currentUserAvatar=safeAvatarUrl(d.avatar||'');currentUserBio=d.bio||'';currentUserStatus=d.statusMode||'online';
    }
    selfUnsub=onSnapshot(doc(db,'users',user.uid),snap=>{
      if(!snap.exists())return;
      const d=snap.data();
      currentUserRole=d.role||'user';currentUserUsername=d.username||'User';
      currentUserAvatar=safeAvatarUrl(d.avatar||'');currentUserBio=d.bio||'';currentUserStatus=d.statusMode||'online';
      updateAllProfileUI();
      document.getElementById('manageTile').classList.toggle('hidden',!isModOrOwner(currentUserRole));
      document.getElementById('manageRoleSection').style.display=currentUserRole==='owner'?'block':'none';
    });
    banUnsub=onSnapshot(doc(db,'bans',user.uid),snap=>{if(snap.exists()){showToast('You have been banned.');signOut(auth)}});
    muteUnsub=onSnapshot(doc(db,'mutes',user.uid),snap=>{currentUserMuted=snap.exists();updateChatInputState()});
    pingPresence(true);
    presenceTimer=setInterval(()=>{pingPresence(true);renderMembersSidebar()},30_000);

    usersUnsub=onSnapshot(collection(db,'users'),snap=>{
      allUsersMap.clear();snap.forEach(d=>allUsersMap.set(d.id,{uid:d.id,...d.data()}));
      renderMembersSidebar();renderDmList();
    });
    dmsUnsub=onSnapshot(query(collection(db,'dms'),where('participants','array-contains',user.uid)),snap=>{
      dmListData=[];snap.forEach(d=>dmListData.push({id:d.id,...d.data()}));
      dmListData.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));
      renderDmList();
    });
    aiChatsUnsub=onSnapshot(query(collection(db,'users',user.uid,'aiChats'),orderBy('updatedAt','desc'),fbLimit(50)),snap=>{
      aiChatsList=[];snap.forEach(d=>aiChatsList.push({id:d.id,...d.data()}));
      renderAiChatsList();
    });

    updateAllProfileUI();
    document.getElementById('manageTile').classList.toggle('hidden',!isModOrOwner(currentUserRole));
    document.getElementById('manageRoleSection').style.display=currentUserRole==='owner'?'block':'none';

    const act=pendingAction;
    hideAuth();
    initAnnouncements();
    if(act==='chat')openChat();
    else if(act==='ai')openAI();
    else if(act==='manage')openManage();
    else if(act==='Profile')openSettings('profile');
  }else{
    allUsersMap.clear();dmListData=[];aiChatsList=[];activeAiChatId=null;aiHistory=[];
    currentUserUsername='';currentUserRole='user';currentUserAvatar='';currentUserBio='';currentUserStatus='online';currentUserMuted=false;
    document.getElementById('manageTile').classList.add('hidden');
    updateAllProfileUI();
    let curTabs=getTabs().filter(t=>!['chat','ai','manage'].includes(t.type));
    if(curTabs.length===0)curTabs.push({id:nextTabId(),url:null,title:'New Tab',type:'home'});
    setTabs(curTabs);setActiveTabId(curTabs[0].id);
    renderTabs();activateTab(curTabs[0]);
  }
});

function showAnnouncement(t){const b=document.getElementById('announceBanner');document.getElementById('announceText').textContent=t;b.classList.add('show');setTimeout(()=>b.classList.remove('show'),5000)}
function initAnnouncements(){if(!currentUser||announceUnsub)return;announceUnsub=onSnapshot(query(collection(db,'announcements'),orderBy('createdAt','desc'),fbLimit(1)),snap=>{snap.forEach(d=>{const data=d.data(),age=Date.now()-(data.createdAt?.toMillis?data.createdAt.toMillis():0);if(age<10000)showAnnouncement(data.text)})})}

/* Chat, Replies, Reactions, Typing, DMs & Reporting */
function getChannelIcon(n){
  if(n==='announcements')return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';
  if(n==='links')return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13.544 10.456a4.368 4.368 0 0 0-6.176 0l-3.089 3.088a4.367 4.367 0 1 0 6.177 6.177L12 18.177"/><path d="M10.456 13.544a4.368 4.368 0 0 0 6.176 0l3.089-3.088a4.367 4.367 0 1 0-6.177-6.177L12 5.823"/></svg>';
  return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
}
function canWriteInChannel(n){if(currentUserMuted)return false;if(activeDmId)return true;if(n==='announcements')return isModOrOwner(currentUserRole);if(n==='links')return currentUserRole==='owner';return true}
function updateChatInputState(){
  const cw=canWriteInChannel(activeChannel),ie=document.getElementById('chatInput'),sb=document.getElementById('chatSend');
  if(currentUserMuted)ie.placeholder='You are muted';
  else if(activeDmId){const peer=allUsersMap.get(activeDmPeerUid);ie.placeholder='Message @'+(peer?.username||'user')+'...'}
  else{
    const slowTxt=channelSlowmodeSec>0&&!isModOrOwner(currentUserRole)?` (${channelSlowmodeSec}s slowmode)`:'';
    ie.placeholder=cw?`Message #${channelLabel(activeChannel)}${slowTxt}... (@user or #channel)`:'Read-only channel';
  }
  ie.disabled=!cw;sb.disabled=!cw;
}

function renderChannelBadges(){
  document.querySelectorAll('.channel[data-ch]').forEach(ch=>{
    const raw=ch.dataset.ch,n=raw==='tech-talk'?CH_TECH:raw,b=ch.querySelector('.ping-badge');
    if(!b)return;
    const c=pingCounts[n]||0;
    if(c>0&&(n!==activeChannel||activeDmId)){b.textContent=c>99?'99+':c;b.style.display='flex'}
    else b.style.display='none';
  });
}
function clearChannelPing(n){pingCounts[n]=0;renderChannelBadges()}

function renderMembersSidebar(){
  const onList=document.getElementById('onlineMembersList'),offList=document.getElementById('offlineMembersList');
  const filter=(document.getElementById('memberFilterInput').value||'').trim().toLowerCase();
  onList.textContent='';offList.textContent='';
  const users=[...allUsersMap.values()].filter(u=>!filter||(u.username||'').toLowerCase().includes(filter)).sort((a,b)=>(a.username||'').localeCompare(b.username||''));
  let onCount=0,offCount=0;
  users.forEach(u=>{
    const on=isUserOnline(u);if(on)onCount++;else offCount++;
    const item=document.createElement('div');item.className='member-item'+(on?'':' offline');item.onclick=()=>openProfileModal(u.uid);
    const av=document.createElement('div');av.className='member-av';renderAvatarEl(av,u.avatar,u.username);
    const dot=document.createElement('span');dot.className='member-status-dot '+(on?(u.statusMode==='idle'?'idle':(u.statusMode==='dnd'?'dnd':'on')):'off');av.appendChild(dot);
    const meta=document.createElement('div');meta.className='member-meta';
    const nm=document.createElement('div');nm.className='member-name';nm.textContent=u.username||'User';
    const rl=document.createElement('div');rl.className='member-role '+roleCssClass(u.role||'user');rl.textContent=u.role||'user';
    meta.append(nm,rl);item.append(av,meta);
    if(on)onList.appendChild(item);else offList.appendChild(item);
  });
  document.getElementById('onlineCountTitle').textContent='ONLINE — '+onCount;
  document.getElementById('offlineCountTitle').textContent='OFFLINE — '+offCount;
}
document.getElementById('memberFilterInput').addEventListener('input',renderMembersSidebar);

function renderDmList(){
  const list=document.getElementById('dmList');list.textContent='';if(!currentUser)return;
  const readMap=getDmReadMap();
  dmListData.forEach(dm=>{
    const peerUid=(dm.participants||[]).find(id=>id!==currentUser.uid);if(!peerUid)return;
    const peer=allUsersMap.get(peerUid),peerName=peer?.username||dm.participantNames?.[peerUid]||'User',peerAv=peer?.avatar||dm.participantAvatars?.[peerUid]||'';
    const row=document.createElement('div');row.className='channel'+(activeDmId===dm.id?' active':'');row.onclick=()=>openDmThread(dm.id,peerUid);
    const av=document.createElement('div');av.className='dm-avatar-mini';renderAvatarEl(av,peerAv,peerName);
    const lbl=document.createElement('span');lbl.className='ch-label';lbl.textContent='@ '+peerName;
    row.append(av,lbl);
    const updatedMs=dm.updatedAt?.toMillis?dm.updatedAt.toMillis():0,lastRead=readMap[dm.id]||0;
    if(activeDmId!==dm.id&&dm.lastSenderUid&&dm.lastSenderUid!==currentUser.uid&&updatedMs>lastRead){
      const badge=document.createElement('span');badge.className='ping-badge';badge.textContent='1';row.appendChild(badge);
    }
    list.appendChild(row);
  });
}

async function startDmWith(peerUid){
  if(!currentUser||!peerUid||peerUid===currentUser.uid)return;
  const pair=[currentUser.uid,peerUid].sort(),dmId=pair[0]+'_'+pair[1],peer=allUsersMap.get(peerUid),ref=doc(db,'dms',dmId);
  const snap=await getDoc(ref);
  if(!snap.exists()){
    await setDoc(ref,{participants:pair,participantNames:{[currentUser.uid]:currentUserUsername,[peerUid]:peer?.username||'User'},participantAvatars:{[currentUser.uid]:currentUserAvatar,[peerUid]:safeAvatarUrl(peer?.avatar||'')},updatedAt:serverTimestamp()});
  }
  closeProfileModal();closeDmPicker();openChat();openDmThread(dmId,peerUid);
}

function openDmThread(dmId,peerUid){
  activeDmId=dmId;activeDmPeerUid=peerUid;markDmRead(dmId);
  document.querySelectorAll('.channel').forEach(c=>c.classList.remove('active'));renderDmList();
  const peer=allUsersMap.get(peerUid),hdr=document.getElementById('chatChannelName');
  hdr.textContent='@ '+(peer?.username||'Direct Message');hdr.onclick=()=>{if(activeDmPeerUid)openProfileModal(activeDmPeerUid)};
  clearReply();updateChatInputState();initChat();document.getElementById('chatInput').focus();
}

function switchChannel(chName){
  const mapped=chName==='tech-talk'?CH_TECH:chName;if(!CHANNELS.includes(mapped))return;
  activeDmId=null;activeDmPeerUid=null;activeChannel=mapped;
  document.querySelectorAll('.channel').forEach(c=>{const id=c.dataset.ch==='tech-talk'?CH_TECH:c.dataset.ch;c.classList.toggle('active',id===mapped)});
  const hdr=document.getElementById('chatChannelName');
  hdr.innerHTML=getChannelIcon(mapped)+' #'+escapeHtml(channelLabel(mapped));hdr.onclick=null;
  clearChannelPing(mapped);clearReply();updateChatInputState();initChat();
  if(canWriteInChannel(activeChannel))document.getElementById('chatInput').focus();
}

document.querySelectorAll('.channel[data-ch]').forEach(ch=>ch.addEventListener('click',()=>switchChannel(ch.dataset.ch)));
document.getElementById('toggleMembersBtn').addEventListener('click',()=>document.getElementById('chatMembers').classList.toggle('collapsed'));

const dmPickerModal=document.getElementById('dmPickerModal');
function closeDmPicker(){dmPickerModal.classList.remove('show')}
function renderDmPickerList(){
  const q=(document.getElementById('dmPickerSearch').value||'').trim().toLowerCase(),list=document.getElementById('dmPickerList');list.textContent='';
  [...allUsersMap.values()].filter(u=>u.uid!==currentUser?.uid&&(!q||(u.username||'').toLowerCase().includes(q))).sort((a,b)=>(a.username||'').localeCompare(b.username||'')).forEach(u=>{
    const row=document.createElement('div');row.className='member-item';row.onclick=()=>startDmWith(u.uid);
    const av=document.createElement('div');av.className='member-av';renderAvatarEl(av,u.avatar,u.username);
    const dot=document.createElement('span');dot.className='member-status-dot '+(isUserOnline(u)?'on':'off');av.appendChild(dot);
    const meta=document.createElement('div');meta.className='member-meta';
    const nm=document.createElement('div');nm.className='member-name';nm.textContent=u.username||'User';
    const rl=document.createElement('div');rl.className='member-role '+roleCssClass(u.role||'user');rl.textContent=u.role||'user';
    meta.append(nm,rl);row.append(av,meta);list.appendChild(row);
  });
}
document.getElementById('openDmPickerBtn').addEventListener('click',()=>{if(!currentUser)return;document.getElementById('dmPickerSearch').value='';renderDmPickerList();dmPickerModal.classList.add('show');document.getElementById('dmPickerSearch').focus()});
document.getElementById('dmPickerSearch').addEventListener('input',renderDmPickerList);
document.getElementById('closeDmPickerBtn').addEventListener('click',closeDmPicker);
dmPickerModal.addEventListener('click',e=>{if(e.target===dmPickerModal)closeDmPicker()});

const shareTabModal=document.getElementById('shareTabModal');
function closeShareModal(){shareTabModal.classList.remove('show')}
document.getElementById('closeShareModalBtn').addEventListener('click',closeShareModal);
shareTabModal.addEventListener('click',e=>{if(e.target===shareTabModal)closeShareModal()});

document.getElementById('shareTabBtn').addEventListener('click',()=>{
  if(!currentUser){showAuth('Chat');return}
  const cur=getTabs().find(t=>t.id===getActiveTabId());
  if(!cur||cur.type!=='url'||!cur.url){showToast('Open a website tab first to share it');return}
  document.getElementById('shareTabPreview').textContent=`${cur.title} — ${cur.url}`;
  const sel=document.getElementById('shareChannelSelect');sel.textContent='';
  CHANNELS.filter(c=>canWriteInChannel(c)).forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent='#'+channelLabel(c);sel.appendChild(o)});
  sel.value=canWriteInChannel(activeChannel)?activeChannel:'general';
  document.getElementById('shareCommentInput').value='';shareTabModal.classList.add('show');
});

document.getElementById('confirmShareBtn').addEventListener('click',async()=>{
  const cur=getTabs().find(t=>t.id===getActiveTabId());
  if(!cur||!cur.url||!currentUser)return;
  const ch=document.getElementById('shareChannelSelect').value,comment=document.getElementById('shareCommentInput').value.trim()||`Shared ${cur.title}`;
  try{
    const colRef=collection(doc(db,'chat',ch),'messages'),batch=writeBatch(db);
    batch.set(doc(colRef),{text:comment,uid:currentUser.uid,displayName:currentUserUsername,role:currentUserRole,avatar:safeAvatarUrl(currentUserAvatar),shareCard:{title:String(cur.title||cur.url).slice(0,120),url:cur.url.slice(0,500)},createdAt:serverTimestamp()});
    batch.update(doc(db,'users',currentUser.uid),{lastMsgAt:serverTimestamp(),lastSeen:serverTimestamp(),online:true});
    await batch.commit();closeShareModal();showToast('Shared to #'+channelLabel(ch));
  }catch(err){showToast('Share failed: '+err.message)}
});

function setReply(id,name,text){
  replyToMsg={id,name,text:String(text||'').slice(0,200)};
  document.getElementById('replyBannerText').textContent=`Replying to @${name}: ${replyToMsg.text.slice(0,60)}`;
  document.getElementById('replyBanner').classList.add('show');document.getElementById('chatInput').focus();
}
function clearReply(){replyToMsg=null;document.getElementById('replyBanner').classList.remove('show')}
document.getElementById('cancelReplyBtn').addEventListener('click',clearReply);

function getActiveMessageCollection(){return activeDmId?collection(doc(db,'dms',activeDmId),'messages'):collection(doc(db,'chat',activeChannel),'messages')}
function getActiveTypingCollection(){return activeDmId?collection(doc(db,'dms',activeDmId),'typing'):collection(doc(db,'chat',activeChannel),'typing')}

function appendRichMessageText(container,text,isLinksChannel=false){
  const rx=/(https?:\/\/[^\s]+|www\.[^\s]+)|@everyone|@([A-Za-z0-9_.-]+)|#([a-z-]+)/gi;
  let last=0,match;
  while((match=rx.exec(text))!==null){
    if(match.index>last)container.appendChild(document.createTextNode(text.slice(last,match.index)));
    const fullMatch=match[0],url=match[1],user=match[2],ch=match[3];
    if(url){
      const clean=url.replace(/[.,!?;:)\]]+$/,''),trail=url.slice(clean.length),href=safeHttpUrl(/^https?:\/\//i.test(clean)?clean:'https://'+clean);
      if(href){
        const a=document.createElement('a');a.className='chat-link';a.href=href;a.textContent=clean;
        if(isLinksChannel){a.target='_blank';a.rel='noopener noreferrer'}else{a.onclick=e=>{e.preventDefault();openEmbeddedTab(href)}}
        container.appendChild(a);
      }else container.appendChild(document.createTextNode(clean));
      if(trail)container.appendChild(document.createTextNode(trail));
    }else if(fullMatch.toLowerCase()==='@everyone'){
      const sp=document.createElement('span');sp.className='ping everyone';sp.textContent=fullMatch;container.appendChild(sp);
    }else if(user){
      const sp=document.createElement('span');sp.className='ping'+(user.toLowerCase()===currentUserUsername.toLowerCase()?' self':'');sp.textContent=fullMatch;
      sp.onclick=()=>{const found=[...allUsersMap.values()].find(u=>(u.username||'').toLowerCase()===user.toLowerCase());if(found)openProfileModal(found.uid)};
      container.appendChild(sp);
    }else if(ch&&(CHANNELS.includes(ch.toLowerCase())||ch.toLowerCase()==='tech-talk')){
      const targetCh=ch.toLowerCase()==='tech-talk'?CH_TECH:ch.toLowerCase();
      const sp=document.createElement('span');sp.className='ch-shout';sp.textContent='#'+channelLabel(targetCh);sp.onclick=()=>switchChannel(targetCh);container.appendChild(sp);
    }else container.appendChild(document.createTextNode(fullMatch));
    last=rx.lastIndex;
  }
  if(last<text.length)container.appendChild(document.createTextNode(text.slice(last)));
}

async function toggleReaction(msgId,emoji,currentArr){
  if(!currentUser||currentUserMuted)return;
  const msgRef=doc(getActiveMessageCollection(),msgId),has=Array.isArray(currentArr)&&currentArr.includes(currentUser.uid);
  try{await updateDoc(msgRef,{[`reactions.${emoji}`]:has?arrayRemove(currentUser.uid):arrayUnion(currentUser.uid)})}
  catch(err){showToast('Reaction failed: '+err.message)}
}

async function writeModLog(action,target,details=''){
  if(!currentUser||!isModOrOwner(currentUserRole))return;
  try{await addDoc(collection(db,'modLogs'),{action,target,details,byUid:currentUser.uid,byName:currentUserUsername,createdAt:serverTimestamp()})}catch{}
}

function initChat(){
  if(!currentUser)return;
  if(chatUnsub){chatUnsub();chatUnsub=null}
  if(typingUnsub){typingUnsub();typingUnsub=null}
  if(metaUnsub){metaUnsub();metaUnsub=null}
  processedMsgIds=new Set();
  const isLinksChannel=!activeDmId&&activeChannel==='links';
  if(!activeDmId){
    clearChannelPing(activeChannel);
    metaUnsub=onSnapshot(doc(db,'chatMeta',activeChannel),snap=>{channelSlowmodeSec=snap.exists()?(snap.data().slowmodeSec||0):0;updateChatInputState()});
  }else{channelSlowmodeSec=0;markDmRead(activeDmId)}

  const typingBar=document.getElementById('typingBar');typingBar.textContent='';
  typingUnsub=onSnapshot(getActiveTypingCollection(),snap=>{
    const who=[],now=Date.now();
    snap.forEach(ds=>{if(ds.id!==currentUser.uid){const d=ds.data(),at=d.at?.toMillis?d.at.toMillis():0;if(now-at<7000&&d.name)who.push(d.name)}});
    typingBar.textContent=who.length>0?who.slice(0,3).join(', ')+(who.length>1?' are typing...':' is typing...'):'';
  });

  const cm=document.getElementById('chatMessages');cm.textContent='';
  const colRef=getActiveMessageCollection(),q=query(colRef,orderBy('createdAt','desc'),fbLimit(100));
  chatUnsub=onSnapshot(q,snap=>{
    if(activeDmId)markDmRead(activeDmId);
    const msgs=[];snap.forEach(ds=>msgs.push(ds));msgs.reverse();
    cm.textContent='';
    msgs.forEach(ds=>{
      const d=ds.data(),mine=d.uid===currentUser.uid,liveUser=allUsersMap.get(d.uid);
      const name=liveUser?.username||d.displayName||'Someone',role=liveUser?.role||d.role||'user',avatar=liveUser?.avatar||d.avatar||'';
      const time=d.createdAt?.toDate?d.createdAt.toDate().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'';
      const el=document.createElement('div');el.className='msg '+(mine?'mine':'other');
      const av=document.createElement('div');av.className='msg-avatar';renderAvatarEl(av,avatar,name);av.onclick=()=>openProfileModal(d.uid);
      const body=document.createElement('div');body.className='msg-body';
      const hdr=document.createElement('div');hdr.className='msg-user';
      const uname=document.createElement('span');uname.className='msg-username';uname.textContent=name;uname.onclick=()=>openProfileModal(d.uid);
      hdr.appendChild(uname);
      if(role==='owner'||role===ROLE_MOD){const rb=document.createElement('span');rb.className='role-badge '+roleCssClass(role);rb.textContent=role.toUpperCase();hdr.appendChild(rb)}

      const acts=document.createElement('div');acts.className='msg-actions';
      const replyBtn=document.createElement('button');replyBtn.className='msg-act-btn';replyBtn.title='Reply';replyBtn.textContent='↩';replyBtn.onclick=()=>setReply(ds.id,name,d.text||'');
      const reactBtn=document.createElement('button');reactBtn.className='msg-act-btn';reactBtn.title='React';reactBtn.textContent='☺';reactBtn.onclick=()=>el.classList.toggle('show-react');
      acts.append(replyBtn,reactBtn);
      if(!mine){
        const repBtn=document.createElement('button');repBtn.className='msg-act-btn';repBtn.title='Report';repBtn.textContent='⚑';
        repBtn.onclick=async()=>{
          try{await addDoc(collection(db,'reports'),{msgId:ds.id,channel:activeDmId?'DM':activeChannel,text:String(d.text||'').slice(0,500),reportedUid:d.uid,reportedName:name,byUid:currentUser.uid,byName:currentUserUsername,createdAt:serverTimestamp()});showToast('Message reported to Staff')}
          catch(err){showToast('Report failed: '+err.message)}
        };
        acts.appendChild(repBtn);
      }
      if(mine||(!activeDmId&&isModOrOwner(currentUserRole))){
        const del=document.createElement('button');del.className='msg-act-btn del';del.title='Delete';del.textContent='×';
        del.onclick=async()=>{
          try{await deleteDoc(doc(colRef,ds.id));if(!mine&&isModOrOwner(currentUserRole))writeModLog('DELETE_MSG',name,String(d.text||'').slice(0,80))}
          catch(err){showToast('Delete failed: '+err.message)}
        };
        acts.appendChild(del);
      }
      hdr.appendChild(acts);body.appendChild(hdr);
      if(d.replyTo&&d.replyTo.text){const rq=document.createElement('div');rq.className='msg-reply-quote';rq.textContent=`↩ @${d.replyTo.name}: ${d.replyTo.text}`;body.appendChild(rq)}

      const content=document.createElement('div');appendRichMessageText(content,d.text||'',isLinksChannel);body.appendChild(content);
      if(d.shareCard&&d.shareCard.url){
        const sc=document.createElement('div');sc.className='msg-share-card';
        const st=document.createElement('div');st.className='msg-share-title';st.textContent=d.shareCard.title||d.shareCard.url;
        const su=document.createElement('div');su.className='msg-share-url';su.textContent=d.shareCard.url;
        sc.append(st,su);sc.onclick=()=>{const safe=safeHttpUrl(d.shareCard.url);if(safe)openEmbeddedTab(safe)};body.appendChild(sc);
      }

      const reacts=d.reactions||{},reactKeys=Object.keys(reacts).filter(k=>Array.isArray(reacts[k])&&reacts[k].length>0);
      if(reactKeys.length>0){
        const rWrap=document.createElement('div');rWrap.className='msg-reactions';
        reactKeys.forEach(em=>{
          const pill=document.createElement('button'),arr=reacts[em];
          pill.className='react-pill'+(arr.includes(currentUser.uid)?' mine':'');pill.textContent=`${em} ${arr.length}`;
          pill.onclick=()=>toggleReaction(ds.id,em,arr);rWrap.appendChild(pill);
        });
        body.appendChild(rWrap);
      }
      const rBar=document.createElement('div');rBar.className='msg-react-bar';
      REACTIONS.forEach(em=>{const ob=document.createElement('button');ob.className='react-opt';ob.textContent=em;ob.onclick=()=>{el.classList.remove('show-react');toggleReaction(ds.id,em,reacts[em]||[])};rBar.appendChild(ob)});
      body.appendChild(rBar);
      const tm=document.createElement('div');tm.className='msg-time';tm.textContent=time;body.appendChild(tm);
      el.append(av,body);cm.appendChild(el);

      if(!processedMsgIds.has(ds.id)){
        processedMsgIds.add(ds.id);const txt=d.text||'';
        if(!activeDmId&&(txt.includes('@'+currentUserUsername)||txt.includes('@everyone'))&&d.uid!==currentUser.uid){pingCounts[activeChannel]=(pingCounts[activeChannel]||0)+1;renderChannelBadges()}
      }
    });
    cm.scrollTop=cm.scrollHeight;
  },err=>{cm.textContent='';const div=document.createElement('div');div.style.cssText='color:#ff6b6b;font-size:12px;text-align:center;';div.textContent='Error: '+err.message;cm.appendChild(div)});
}

async function sendChat(){
  const inp=document.getElementById('chatInput'),t=inp.value.trim();
  if(!t||!currentUser)return;
  if(currentUserMuted){showToast('You are muted');return}
  if(!canWriteInChannel(activeChannel)){showToast('You cannot post in this channel');return}
  if(t.length>1000){showToast('Message too long (max 1000 chars)');return}
  if(t.includes('@everyone')&&!isModOrOwner(currentUserRole)){showToast('Insufficient permission for @everyone');return}
  const now=Date.now(),minGap=(!activeDmId&&!isModOrOwner(currentUserRole)&&channelSlowmodeSec>0)?channelSlowmodeSec*1000:900;
  if(now-lastChatSentMs<minGap){showToast(`Slowmode active: wait ${Math.ceil((minGap-(now-lastChatSentMs))/1000)}s`);return}
  lastChatSentMs=now;const savedReply=replyToMsg;inp.value='';clearReply();hideAutocomplete();
  try{deleteDoc(doc(getActiveTypingCollection(),currentUser.uid))}catch{}

  try{
    const colRef=getActiveMessageCollection(),batch=writeBatch(db);
    const msgData={text:t,uid:currentUser.uid,displayName:currentUserUsername,role:currentUserRole,avatar:safeAvatarUrl(currentUserAvatar),createdAt:serverTimestamp()};
    if(savedReply)msgData.replyTo=savedReply;
    batch.set(doc(colRef),msgData);
    batch.update(doc(db,'users',currentUser.uid),{lastMsgAt:serverTimestamp(),lastSeen:serverTimestamp(),online:true});
    if(activeDmId)batch.update(doc(db,'dms',activeDmId),{updatedAt:serverTimestamp(),lastSenderUid:currentUser.uid});
    await batch.commit();
  }catch(err){inp.value=t;if(savedReply)setReply(savedReply.id,savedReply.name,savedReply.text);showToast('Failed to send: '+err.message)}
}

document.getElementById('chatSend').addEventListener('click',sendChat);
const chatInputEl=document.getElementById('chatInput'),acBox=document.getElementById('chatAutocomplete');
function hideAutocomplete(){acBox.classList.remove('show');acBox.textContent=''}
chatInputEl.addEventListener('input',()=>{
  if(currentUser&&!currentUserMuted&&canWriteInChannel(activeChannel)){
    const now=Date.now();
    if(now-lastTypingSentMs>2500){lastTypingSentMs=now;setDoc(doc(getActiveTypingCollection(),currentUser.uid),{name:currentUserUsername,at:serverTimestamp()}).catch(()=>{})}
  }
  const val=chatInputEl.value,match=val.match(/(?:^|\s)([@#])([A-Za-z0-9_.-]*)$/);
  if(!match){hideAutocomplete();return}
  const sigil=match[1],q=match[2].toLowerCase();
  let items=sigil==='@'?[...allUsersMap.values()].map(u=>u.username).filter(Boolean).filter(n=>n.toLowerCase().startsWith(q)).slice(0,6):CHANNELS.map(channelLabel).filter(c=>c.startsWith(q)).slice(0,6);
  if(items.length===0){hideAutocomplete();return}
  acBox.textContent='';
  items.forEach(item=>{const row=document.createElement('div');row.className='ac-item';row.textContent=sigil+item;row.onclick=()=>{chatInputEl.value=val.replace(/([@#])[A-Za-z0-9_.-]*$/,sigil+item+' ');hideAutocomplete();chatInputEl.focus()};acBox.appendChild(row)});
  acBox.classList.add('show');
});
chatInputEl.addEventListener('keydown',e=>{if(e.key==='Escape')hideAutocomplete();if(e.key==='Enter')sendChat()});

/* Profile Modal */
const profileModal=document.getElementById('profileModal');
function closeProfileModal(){profileModal.classList.remove('show')}
document.getElementById('closeProfileModalBtn').addEventListener('click',closeProfileModal);
profileModal.addEventListener('click',e=>{if(e.target===profileModal)closeProfileModal()});

async function openProfileModal(uid){
  if(!uid)return;
  let u=allUsersMap.get(uid);
  if(!u){const s=await getDoc(doc(db,'users',uid));if(s.exists())u={uid:s.id,...s.data()}}
  if(!u){showToast('User not found');return}
  renderAvatarEl(document.getElementById('pmAvatar'),u.avatar,u.username);
  const pmName=document.getElementById('pmName');pmName.textContent=u.username||'User';
  const roleBadge=document.createElement('span');roleBadge.className='role-badge '+roleCssClass(u.role||'user');
  roleBadge.style.cssText='font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(124,58,237,.2);color:#c4b5fd;';
  if(u.role==='owner')roleBadge.style.cssText='font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(255,50,50,.2);color:#ff6b6b;';
  roleBadge.textContent=(u.role||'user').toUpperCase();pmName.appendChild(roleBadge);
  const online=isUserOnline(u),pmStatus=document.getElementById('pmStatus');
  pmStatus.textContent=online?'● '+(u.statusMode==='idle'?'Idle':(u.statusMode==='dnd'?'Do Not Disturb':'Online')):'○ Offline';
  pmStatus.style.color=online?(u.statusMode==='idle'?'#f59e0b':(u.statusMode==='dnd'?'#ef4444':'#22c55e')):'#777';
  document.getElementById('pmBio').textContent=u.bio?.trim()||'No bio set.';

  const actions=document.getElementById('pmActions');actions.textContent='';
  if(currentUser&&uid===currentUser.uid){
    const b=document.createElement('button');b.className='primary-btn';b.textContent='EDIT PROFILE';b.onclick=()=>{closeProfileModal();openSettings('profile')};actions.appendChild(b);
  }else if(currentUser){
    const dmBtn=document.createElement('button');dmBtn.className='primary-btn';dmBtn.textContent='DIRECT MESSAGE';dmBtn.onclick=()=>startDmWith(uid);actions.appendChild(dmBtn);
    if(isModOrOwner(currentUserRole)&&u.role!=='owner'&&(u.role!==ROLE_MOD||currentUserRole==='owner')){
      const muteDoc=await getDoc(doc(db,'mutes',uid)),isMuted=muteDoc.exists();
      const muteBtn=document.createElement('button');muteBtn.className='secondary-btn';muteBtn.textContent=isMuted?'UNMUTE':'MUTE';
      muteBtn.onclick=async()=>{
        try{
          if(isMuted){await deleteDoc(doc(db,'mutes',uid));writeModLog('UNMUTE',u.username)}
          else{await setDoc(doc(db,'mutes',uid),{uid,username:u.username,by:currentUserUsername,createdAt:serverTimestamp()});writeModLog('MUTE',u.username)}
          showToast((isMuted?'Unmuted ':'Muted ')+u.username);openProfileModal(uid);
        }catch(e){showToast('Error: '+e.message)}
      };
      const banBtn=document.createElement('button');banBtn.className='danger-btn';banBtn.textContent='BAN';
      banBtn.onclick=async()=>{
        try{await setDoc(doc(db,'bans',uid),{uid,username:u.username,bannedBy:currentUserUsername,createdAt:serverTimestamp()});writeModLog('BAN',u.username);showToast('Banned '+u.username);closeProfileModal()}
        catch(e){showToast('Error: '+e.message)}
      };
      actions.append(muteBtn,banBtn);
    }
  }
  profileModal.classList.add('show');
}

/* Pixel AI (Markdown + KaTeX Math Rendering) */
function renderMathFallback(expr){
  let s=escapeHtml(expr.trim());
  const sym={
    '\\\\times':'×','\\\\div':'÷','\\\\pm':'±','\\\\mp':'∓','\\\\cdot':'·',
    '\\\\pi':'π','\\\\theta':'θ','\\\\alpha':'α','\\\\beta':'β','\\\\gamma':'γ',
    '\\\\delta':'δ','\\\\Delta':'Δ','\\\\sigma':'σ','\\\\lambda':'λ','\\\\mu':'μ',
    '\\\\omega':'ω','\\\\Omega':'Ω','\\\\phi':'φ','\\\\infty':'∞','\\\\sum':'∑',
    '\\\\prod':'∏','\\\\int':'∫','\\\\partial':'∂','\\\\nabla':'∇',
    '\\\\le':'≤','\\\\leq':'≤','\\\\ge':'≥','\\\\geq':'≥','\\\\ne':'≠','\\\\neq':'≠',
    '\\\\approx':'≈','\\\\equiv':'≡','\\\\to':'→','\\\\rightarrow':'→','\\\\leftarrow':'←',
    '\\\\Rightarrow':'⇒','\\\\therefore':'∴','\\\\degree':'°','\\^\\\\circ':'°'
  };
  for(const[k,v]of Object.entries(sym))s=s.replace(new RegExp(k+'(?![a-zA-Z])','g'),v);
  s=s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g,'($1)/($2)');
  s=s.replace(/\\sqrt\{([^{}]+)\}/g,'√($1)');
  s=s.replace(/\^\{([^{}]+)\}/g,'<sup>$1</sup>').replace(/\^([a-zA-Z0-9])/g,'<sup>$1</sup>');
  s=s.replace(/_\{([^{}]+)\}/g,'<sub>$1</sub>').replace(/_([a-zA-Z0-9])/g,'<sub>$1</sub>');
  return s;
}

function createMathSpan(expr,displayMode=false){
  const el=document.createElement(displayMode?'div':'span');
  if(displayMode)el.className='math-block';
  if(window.katex){
    el.innerHTML=window.katex.renderToString(expr.trim(),{displayMode,throwOnError:false,strict:false});
  }else{
    el.innerHTML=renderMathFallback(expr);
  }
  return el;
}

function renderInlineMarkdown(parent,text){
  const rx=/(`[^`]+`|\\\([\s\S]+?\\\)|\$(?!\s|\d+(?:[.,]\d+)?(?:\s|$))(?:\\.|[^$\n])+?(?<!\s)\$(?!\d)|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last=0,m;
  while((m=rx.exec(text))!==null){
    if(m.index>last)parent.appendChild(document.createTextNode(text.slice(last,m.index)));
    const tok=m[0];
    if(tok.startsWith('`')&&tok.endsWith('`')){const c=document.createElement('code');c.textContent=tok.slice(1,-1);parent.appendChild(c)}
    else if(tok.startsWith('\\(')&&tok.endsWith('\\)')){parent.appendChild(createMathSpan(tok.slice(2,-2),false))}
    else if(tok.startsWith('$')&&tok.endsWith('$')){parent.appendChild(createMathSpan(tok.slice(1,-1),false))}
    else if(tok.startsWith('**')&&tok.endsWith('**')){const s=document.createElement('strong');renderInlineMarkdown(s,tok.slice(2,-2));parent.appendChild(s)}
    else if(tok.startsWith('*')&&tok.endsWith('*')){const em=document.createElement('em');renderInlineMarkdown(em,tok.slice(1,-1));parent.appendChild(em)}
    last=rx.lastIndex;
  }
  if(last<text.length)parent.appendChild(document.createTextNode(text.slice(last)));
}

function renderMarkdownInto(container,rawText){
  container.textContent='';
  String(rawText||'').split(/(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g).forEach(seg=>{
    if(seg.startsWith('```')&&seg.endsWith('```')){
      const pre=document.createElement('pre'),codeText=seg.slice(3,-3).replace(/^[a-zA-Z0-9_-]+\n/,'');
      const copyBtn=document.createElement('button');copyBtn.className='copy-code-btn';copyBtn.textContent='Copy';
      copyBtn.onclick=()=>{navigator.clipboard?.writeText(codeText);copyBtn.textContent='Copied!';setTimeout(()=>copyBtn.textContent='Copy',1200)};
      const code=document.createElement('code');code.textContent=codeText;pre.append(copyBtn,code);container.appendChild(pre);return;
    }
    if((seg.startsWith('$$')&&seg.endsWith('$$'))||(seg.startsWith('\\[')&&seg.endsWith('\\]'))){
      container.appendChild(createMathSpan(seg.slice(2,-2),true));return;
    }
    let listEl=null,listTag='';
    seg.split('\n').forEach(line=>{
      const bullet=line.match(/^\s*[-*]\s+(.*)$/),numItem=line.match(/^\s*\d+\.\s+(.*)$/),heading=line.match(/^(#{1,3})\s+(.*)$/);
      if(bullet){
        if(!listEl||listTag!=='ul'){listEl=document.createElement('ul');listTag='ul';container.appendChild(listEl)}
        const li=document.createElement('li');renderInlineMarkdown(li,bullet[1]);listEl.appendChild(li);
      }else if(numItem){
        if(!listEl||listTag!=='ol'){listEl=document.createElement('ol');listTag='ol';container.appendChild(listEl)}
        const li=document.createElement('li');renderInlineMarkdown(li,numItem[1]);listEl.appendChild(li);
      }else{
        listEl=null;listTag='';
        if(heading){const h=document.createElement('h'+heading[1].length);renderInlineMarkdown(h,heading[2]);container.appendChild(h)}
        else if(line.trim()===''){const p=document.createElement('div');p.style.height='6px';container.appendChild(p)}
        else{const p=document.createElement('p');renderInlineMarkdown(p,line);container.appendChild(p)}
      }
    });
  });
}

function addAiMessage(role,text,image=''){
  const c=document.getElementById('aiMessages'),el=document.createElement('div');el.className='ai-msg '+role;
  const sender=document.createElement('div');sender.className='ai-sender';sender.textContent=role==='user'?'YOU':'PIXEL';
  const content=document.createElement('div');content.className='ai-content';
  if(role==='assistant')renderMarkdownInto(content,text);else content.textContent=text;
  el.append(sender,content);
  if(image&&role==='user'){const im=document.createElement('img');im.className='ai-msg-img';im.src=image;el.appendChild(im)}
  c.appendChild(el);c.scrollTop=c.scrollHeight;return{el,content};
}

function renderAiMessagesList(messages){
  const c=document.getElementById('aiMessages');c.textContent='';
  if(!messages||messages.length===0){addAiMessage('assistant',"Hey! I'm Pixel AI. Paste screenshots (Ctrl+V), attach your active tab, or ask anything.");return}
  messages.forEach(m=>addAiMessage(m.role,m.text,m.image||''));
}

function renderAiChatsList(){
  const list=document.getElementById('aiChatList');list.textContent='';
  aiChatsList.forEach(chat=>{
    const item=document.createElement('div');item.className='ai-chat-item'+(chat.id===activeAiChatId?' active':'');
    item.onclick=()=>{
      activeAiChatId=chat.id;aiHistory=Array.isArray(chat.messages)?chat.messages.slice():[];
      const ms=document.getElementById('aiModelSelect');
      if(chat.model&&[...ms.options].some(o=>o.value===chat.model))ms.value=chat.model;
      else ms.value='gpt-6-luna';
      renderAiMessagesList(aiHistory);renderAiChatsList();
    };
    const title=document.createElement('span');title.className='ai-chat-title';title.textContent=chat.title||'New Chat';
    const ren=document.createElement('button');ren.className='ai-chat-btn';ren.textContent='✎';ren.title='Rename';
    ren.onclick=async e=>{e.stopPropagation();const nt=prompt('Rename chat:',chat.title||'New Chat');if(nt&&nt.trim()&&currentUser)await updateDoc(doc(db,'users',currentUser.uid,'aiChats',chat.id),{title:nt.trim().slice(0,120),updatedAt:serverTimestamp()})};
    const del=document.createElement('button');del.className='ai-chat-btn del';del.textContent='×';del.title='Delete';
    del.onclick=async e=>{e.stopPropagation();if(!currentUser)return;await deleteDoc(doc(db,'users',currentUser.uid,'aiChats',chat.id));if(activeAiChatId===chat.id){activeAiChatId=null;aiHistory=[];renderAiMessagesList([])}};
    item.append(title,ren,del);list.appendChild(item);
  });
}

document.getElementById('aiNewChatBtn').addEventListener('click',()=>{activeAiChatId=null;aiHistory=[];renderAiMessagesList([]);renderAiChatsList();document.getElementById('aiInput').focus()});

function updateAiCtxBar(){
  const bar=document.getElementById('aiCtxBar'),lbl=document.getElementById('aiCtxLabel'),parts=[];
  if(pendingAiTabCtx)parts.push(`Tab: ${pendingAiTabCtx.title}`);if(pendingAiImage)parts.push('Image attached');
  if(parts.length>0){lbl.textContent=parts.join(' · ');bar.classList.add('show')}else bar.classList.remove('show');
}
document.getElementById('aiClearCtxBtn').addEventListener('click',()=>{pendingAiTabCtx=null;pendingAiImage='';updateAiCtxBar()});
document.getElementById('aiAttachTabBtn').addEventListener('click',()=>{
  const webTab=getTabs().find(t=>t.type==='url'&&t.url&&t.iframe);
  if(!webTab){showToast('No active webpage tab open');return}
  let text='';try{text=(webTab.iframe.contentDocument?.body?.innerText||'').slice(0,6000)}catch{}
  pendingAiTabCtx={url:webTab.url,title:webTab.title||webTab.url,text};updateAiCtxBar();showToast('Attached active tab to Pixel AI');
});
document.getElementById('aiImgBtn').addEventListener('click',()=>document.getElementById('aiImgInput').click());
document.getElementById('aiImgInput').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;pendingAiImage=await fileToDataUri(f,800,0.8);updateAiCtxBar();e.target.value=''});
document.getElementById('aiInput').addEventListener('paste',async e=>{const item=[...(e.clipboardData?.items||[])].find(i=>i.type.startsWith('image/'));if(!item)return;const f=item.getAsFile();if(!f)return;pendingAiImage=await fileToDataUri(f,800,0.8);updateAiCtxBar();showToast('Screenshot attached')});

async function saveAiChatToAccount(model){
  if(!currentUser||aiHistory.length===0)return;
  const firstUserMsg=aiHistory.find(m=>m.role==='user')?.text||'Image Chat',existing=aiChatsList.find(c=>c.id===activeAiChatId),title=existing?.title||firstUserMsg.slice(0,48);
  const payload={title,model,messages:aiHistory.slice(-100).map(m=>({role:m.role,text:m.text})),updatedAt:serverTimestamp()};
  if(activeAiChatId)await setDoc(doc(db,'users',currentUser.uid,'aiChats',activeAiChatId),payload,{merge:true});
  else{const ref=await addDoc(collection(db,'users',currentUser.uid,'aiChats'),payload);activeAiChatId=ref.id}
}

async function runAiRequest(reqMessages,model){
  const persona=document.getElementById('aiPersonaSelect').value,msgWrap=document.getElementById('aiMessages'),sb=document.getElementById('aiSend');
  sb.disabled=true;
  const {el,content}=addAiMessage('assistant',''),le=document.createElement('div');le.className='ai-loading';le.textContent='Thinking';content.appendChild(le);
  let fullReply='';
  try{
    const idToken=await currentUser.getIdToken();
    const r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},body:JSON.stringify({model,messages:reqMessages,persona,tabContext:pendingAiTabCtx,stream:true})});
    if(!r.ok){const errData=await r.json().catch(()=>({}));throw new Error(errData.error||`HTTP ${r.status}`)}
    const reader=r.body.getReader(),dec=new TextDecoder();let buf='';
    while(true){
      const{value,done}=await reader.read();if(done)break;
      buf+=dec.decode(value,{stream:true});const lines=buf.split('\n');buf=lines.pop()||'';
      for(const line of lines){
        if(!line.startsWith('data:'))continue;
        try{const ev=JSON.parse(line.slice(5).trim());if(ev.chunk){fullReply+=ev.chunk;renderMarkdownInto(content,fullReply);msgWrap.scrollTop=msgWrap.scrollHeight}}catch{}
      }
    }
    if(!fullReply){fullReply='(no response)';renderMarkdownInto(content,fullReply)}
    return fullReply;
  }catch(err){el.remove();addAiMessage('assistant','Error: '+err.message);return null}
  finally{sb.disabled=false;document.getElementById('aiInput').focus()}
}

async function sendAi(){
  const inp=document.getElementById('aiInput'),t=inp.value.trim();if((!t&&!pendingAiImage)||!currentUser)return;
  const model=document.getElementById('aiModelSelect').value,promptText=t||'Analyze this image.',img=pendingAiImage;
  inp.value='';pendingAiImage='';updateAiCtxBar();
  if(aiHistory.length===0)document.getElementById('aiMessages').textContent='';
  addAiMessage('user',promptText,img);
  const userMsg={role:'user',text:promptText};if(img)userMsg.image=img;
  const reply=await runAiRequest([...aiHistory,userMsg],model);
  if(reply!==null){aiHistory.push({role:'user',text:promptText},{role:'assistant',text:reply});await saveAiChatToAccount(model)}
}

document.getElementById('aiRegenBtn').addEventListener('click',async()=>{
  if(!currentUser||aiHistory.length===0)return;
  if(aiHistory[aiHistory.length-1].role==='assistant')aiHistory.pop();
  const model=document.getElementById('aiModelSelect').value;renderAiMessagesList(aiHistory);
  const reply=await runAiRequest(aiHistory,model);
  if(reply!==null){aiHistory.push({role:'assistant',text:reply});await saveAiChatToAccount(model)}
});
document.getElementById('aiSend').addEventListener('click',sendAi);
document.getElementById('aiInput').addEventListener('keydown',e=>{if(e.key==='Enter')sendAi()});

/* Staff Panel */
(function initSlowmodeSelect(){
  const sel=document.getElementById('slowChSelect');
  CHANNELS.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent='#'+channelLabel(c);sel.appendChild(o)});
})();

function startStaffListeners(){
  if(!isModOrOwner(currentUserRole))return;
  if(!bansListUnsub){
    bansListUnsub=onSnapshot(collection(db,'bans'),snap=>{
      const el=document.getElementById('bannedList');el.textContent='';
      snap.forEach(ds=>{
        const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';
        const sp=document.createElement('span');sp.textContent=`${d.username||ds.id} (by ${d.bannedBy||'staff'})`;
        const btn=document.createElement('button');btn.className='secondary-btn';btn.style.padding='3px 8px';btn.textContent='Unban';
        btn.onclick=async()=>{await deleteDoc(doc(db,'bans',ds.id));writeModLog('UNBAN',d.username||ds.id);showToast('Unbanned '+(d.username||ds.id))};
        row.append(sp,btn);el.appendChild(row);
      });
    });
  }
  if(!mutesListUnsub){
    mutesListUnsub=onSnapshot(collection(db,'mutes'),snap=>{
      const el=document.getElementById('mutedList');el.textContent='';
      snap.forEach(ds=>{
        const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';
        const sp=document.createElement('span');sp.textContent=`${d.username||ds.id} (by ${d.by||'staff'})`;
        const btn=document.createElement('button');btn.className='secondary-btn';btn.style.padding='3px 8px';btn.textContent='Unmute';
        btn.onclick=async()=>{await deleteDoc(doc(db,'mutes',ds.id));writeModLog('UNMUTE',d.username||ds.id);showToast('Unmuted '+(d.username||ds.id))};
        row.append(sp,btn);el.appendChild(row);
      });
    });
  }
  if(!reportsUnsub){
    reportsUnsub=onSnapshot(query(collection(db,'reports'),orderBy('createdAt','desc'),fbLimit(30)),snap=>{
      const el=document.getElementById('reportsList');el.textContent='';
      snap.forEach(ds=>{
        const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';row.style.cssText='flex-direction:column;align-items:stretch';
        const top=document.createElement('div');top.style.cssText='display:flex;justify-content:space-between;color:#fca5a5';
        top.textContent=`@${d.reportedName} in #${channelLabel(d.channel)} (by ${d.byName})`;
        const txt=document.createElement('div');txt.style.color='#ccc';txt.textContent=d.text;
        const btns=document.createElement('div');btns.style.cssText='display:flex;gap:6px;margin-top:4px';
        const dis=document.createElement('button');dis.className='secondary-btn';dis.style.padding='3px 8px';dis.textContent='Dismiss';dis.onclick=()=>deleteDoc(doc(db,'reports',ds.id));
        const mut=document.createElement('button');mut.className='danger-btn';mut.style.padding='3px 8px';mut.textContent='Mute User';
        mut.onclick=async()=>{await setDoc(doc(db,'mutes',d.reportedUid),{uid:d.reportedUid,username:d.reportedName,by:currentUserUsername,createdAt:serverTimestamp()});writeModLog('MUTE_REPORT',d.reportedName,d.text.slice(0,60));await deleteDoc(doc(db,'reports',ds.id))};
        btns.append(dis,mut);row.append(top,txt,btns);el.appendChild(row);
      });
    });
  }
  if(!logsUnsub){
    logsUnsub=onSnapshot(query(collection(db,'modLogs'),orderBy('createdAt','desc'),fbLimit(40)),snap=>{
      const el=document.getElementById('auditLogList');el.textContent='';
      snap.forEach(ds=>{const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';row.textContent=`[${d.action}] ${d.target} — by ${d.byName}${d.details?' ('+d.details+')':''}`;el.appendChild(row)});
    });
  }
}

document.getElementById('announceBtn').addEventListener('click',async()=>{
  const t=document.getElementById('announceInput').value.trim();if(!t)return;
  const s=document.getElementById('announceStatus');
  try{await addDoc(collection(db,'announcements'),{text:t,by:currentUserUsername,createdAt:serverTimestamp()});writeModLog('ANNOUNCE','global',t.slice(0,60));s.textContent='Done: Announcement sent';document.getElementById('announceInput').value='';showAnnouncement(t)}
  catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('setSlowBtn').addEventListener('click',async()=>{
  const ch=document.getElementById('slowChSelect').value,sec=Number(document.getElementById('slowSecSelect').value),s=document.getElementById('slowStatus');
  try{await setDoc(doc(db,'chatMeta',ch),{slowmodeSec:sec,updatedBy:currentUserUsername,updatedAt:serverTimestamp()});writeModLog('SLOWMODE','#'+channelLabel(ch),`${sec}s`);s.textContent=`Slowmode for #${channelLabel(ch)} set to ${sec}s`}
  catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('banBtn').addEventListener('click',async()=>{
  const n=document.getElementById('banName').value.trim().toLowerCase();if(!n)return;
  const s=document.getElementById('modActionStatus');s.textContent='Searching...';
  try{
    const us=await getDocs(collection(db,'users'));let f=null;us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
    if(!f){s.textContent='User not found';return}
    if(f.data.role==='owner'){s.textContent='Cannot ban owner';return}
    if(f.data.role===ROLE_MOD&&currentUserRole!=='owner'){s.textContent='Insufficient permission';return}
    await setDoc(doc(db,'bans',f.id),{uid:f.id,username:f.data.username,bannedBy:currentUserUsername,createdAt:serverTimestamp()});
    writeModLog('BAN',f.data.username);s.textContent='Done: Banned '+f.data.username;document.getElementById('banName').value='';
  }catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('muteBtn').addEventListener('click',async()=>{
  const n=document.getElementById('muteName').value.trim().toLowerCase();if(!n)return;
  const s=document.getElementById('modActionStatus');s.textContent='Searching...';
  try{
    const us=await getDocs(collection(db,'users'));let f=null;us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
    if(!f){s.textContent='User not found';return}
    if(f.data.role==='owner'){s.textContent='Cannot mute owner';return}
    await setDoc(doc(db,'mutes',f.id),{uid:f.id,username:f.data.username,by:currentUserUsername,createdAt:serverTimestamp()});
    writeModLog('MUTE',f.data.username);s.textContent='Done: Muted '+f.data.username;document.getElementById('muteName').value='';
  }catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('roleBtn').addEventListener('click',async()=>{
  const n=document.getElementById('roleName').value.trim().toLowerCase(),r=document.getElementById('roleVal').value.trim();
  if(!n||!r)return;
  if(![ROLE_MOD,'owner','user'].includes(r)){document.getElementById('roleStatus').textContent='Invalid role';return}
  const s=document.getElementById('roleStatus');s.textContent='Searching...';
  try{
    const us=await getDocs(collection(db,'users'));let f=null;us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
    if(!f){s.textContent='User not found';return}
    await updateDoc(doc(db,'users',f.id),{role:r,updatedAt:serverTimestamp()});
    writeModLog('ROLE',f.data.username,r);s.textContent='Done: Set '+f.data.username+' to '+r;
    document.getElementById('roleName').value='';document.getElementById('roleVal').value='';
  }catch(e){s.textContent='Error: '+e.message}
});

/* Wire Bridge Callbacks */
registerCallbacks({
  onUserProfileClick:()=>{if(currentUser)openProfileModal(currentUser.uid);else showAuth('your account')},
  onSignOut:()=>signOut(auth),
  onSignInPrompt:()=>{closeSettings();showAuth('Profile')},
  onSaveProfile:saveUserProfile,
  onOpenSettingsProfile:()=>{
    const signedIn=!!currentUser;
    document.getElementById('settingsProfileSignedIn').style.display=signedIn?'block':'none';
    document.getElementById('settingsProfileSignedOut').style.display=signedIn?'none':'block';
    if(signedIn){
      settingsAvatarData=currentUserAvatar;
      renderAvatarEl(document.getElementById('settingsAvatarPreview'),settingsAvatarData,currentUserUsername);
      document.getElementById('settingsStatusSelect').value=currentUserStatus||'online';
      const canRename=isModOrOwner(currentUserRole),unameInp=document.getElementById('settingsUsernameInput');
      unameInp.value=currentUserUsername;unameInp.disabled=!canRename;
      document.getElementById('usernameLockNote').textContent=canRename?'':'(Staff only)';
      document.getElementById('settingsBioInput').value=currentUserBio;
    }
  },
  onTabActivate:tab=>{
    if(tab.type==='chat'){initChat();document.getElementById('chatInput').focus()}
    else if(tab.type==='manage'){startStaffListeners()}
  },
  canAccessType:type=>{
    if(!currentUser){showAuth(type==='chat'?'Chat':(type==='ai'?'Pixel AI':'Staff'));return false}
    if(type==='manage'&&!isModOrOwner(currentUserRole)){showToast('No permission');return false}
    return true;
  }
});

updateAllProfileUI();
