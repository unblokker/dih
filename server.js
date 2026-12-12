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
