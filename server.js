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
