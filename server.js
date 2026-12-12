import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import express from "express";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { createBareServer } from "@tomphttp/bare-server-node";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const dirOf = (specifier) => path.dirname(require.resolve(specifier));

const bareServer = createBareServer("/bare/");
const app = express();
const PORT = Number(process.env.PORT || 8080);

// Allow embedding without COEP iframe blocking
app.use((_req, res, next) => {
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  next();
});

// Mount Scramjet engine, controller, utils, and Bare transport assets
app.use("/scram/", express.static(scramjetPath));
app.use("/controller/", express.static(dirOf("@mercuryworkshop/scramjet-controller")));
app.use("/utils/", express.static(dirOf("@mercuryworkshop/scramjet-utils")));
app.use("/baremod/", express.static(dirOf("@mercuryworkshop/bare-transport")));

// Serve Pixelated frontend
app.use(express.static(path.join(__dirname, "public")));

const handleRequest = (req, res) => {
  if (bareServer.shouldRoute(req)) {
    bareServer.routeRequest(req, res);
    return;
  }
  app(req, res);
};

// Export handler for Vercel Serverless Functions
export default handleRequest;

// Run HTTP server when started locally (`npm start`)
if (!process.env.VERCEL) {
  const server = http.createServer(handleRequest);
  server.on("upgrade", (req, socket, head) => {
    if (bareServer.shouldRoute(req)) {
      bareServer.routeUpgrade(req, socket, head);
      return;
    }
    socket.end();
  });

  server.listen(PORT, () => {
    console.log(`Pixelated listening at http://localhost:${PORT}`);
  });
}