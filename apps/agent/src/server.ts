import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import { PROTOCOL_VERSION, isClientMessage, type ServerMessage } from "@terminal-buddy/protocol";
import type { Runner } from "./runner.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Serves the phone app (apps/web/dist) and a WebSocket at /ws.
 * Only a phone holding the session token (from the link or QR code) can connect to /ws.
 */
export function startServer(opts: { port: number; token: string; webRoot: string | null; laptop: string; runner: Runner }) {
  const { token, webRoot, runner } = opts;

  const server = http.createServer((req, res) => {
    if (!webRoot) {
      res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
      res.end("The phone app is not built yet. On the laptop run: pnpm --filter @terminal-buddy/web build");
      return;
    }
    const url = new URL(req.url ?? "/", "http://x");
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    let file = path.resolve(webRoot, rel || "index.html");
    // Never serve anything outside the web build folder.
    if (!file.startsWith(path.resolve(webRoot) + path.sep) && file !== path.resolve(webRoot)) {
      res.writeHead(403).end();
      return;
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(webRoot, "index.html");
    const ext = path.extname(file);
    res.writeHead(200, {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "cache-control": rel.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    });
    fs.createReadStream(file).pipe(res);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const clients = new Set<WebSocket>();

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (url.pathname !== "/ws" || !sameToken(url.searchParams.get("t") ?? "", token)) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
  });

  const send = (ws: WebSocket, msg: ServerMessage) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  };
  const broadcast = (msg: ServerMessage) => {
    const data = JSON.stringify(msg);
    for (const ws of clients) if (ws.readyState === ws.OPEN) ws.send(data);
  };

  wss.on("connection", (ws) => {
    clients.add(ws);
    send(ws, { type: "hello", v: PROTOCOL_VERSION, laptop: opts.laptop, now: Date.now(), run: runner.snapshot() });
    ws.on("message", (raw) => {
      let msg: unknown;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      // The only thing a phone may do in Phase 1 is stop the current run.
      if (isClientMessage(msg) && msg.type === "stop" && msg.runId === runner.info.id) runner.stop();
    });
    ws.on("close", () => clients.delete(ws));
  });

  // Batch output a little so a chatty build doesn't send thousands of tiny frames.
  let pending = "";
  let timer: NodeJS.Timeout | null = null;
  const flush = () => {
    timer = null;
    if (!pending) return;
    broadcast({ type: "output", runId: runner.info.id, data: pending });
    pending = "";
  };
  runner.on("output", (data) => {
    pending += data;
    timer ??= setTimeout(flush, 80);
  });
  runner.on("progress", (value) => broadcast({ type: "progress", runId: runner.info.id, value }));
  runner.on("end", (status, exitCode, endedAt) => {
    flush();
    broadcast({ type: "run-end", runId: runner.info.id, status, exitCode, endedAt });
  });

  return new Promise<http.Server>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port, "0.0.0.0", () => resolve(server));
  });
}
