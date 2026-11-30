import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import { isClientMessage, type ServerMessage } from "@terminal-buddy/protocol";
import type { Session } from "./session.js";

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
 * Local transport: serves the phone app (web build) and a WebSocket at /ws on this laptop.
 * Used on the same Wi-Fi and behind `--tunnel`. Only a phone with the session token can connect.
 */
export function startServer(opts: { port: number; token: string; webRoot: string | null; session: Session }) {
  const { token, webRoot, session } = opts;

  const server = http.createServer((req, res) => {
    if (!webRoot) {
      res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
      res.end("The phone app is missing from this install.");
      return;
    }
    const url = new URL(req.url ?? "/", "http://x");
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const root = path.resolve(webRoot);
    let file = path.resolve(root, rel || "index.html");
    // Never serve anything outside the web build folder.
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, "index.html");
    const ext = path.extname(file);
    const isSW = path.basename(file) === "sw.js";
    res.writeHead(200, {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "cache-control": rel.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      ...(isSW ? { "service-worker-allowed": "/" } : {}),
    });
    fs.createReadStream(file).pipe(res);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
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

  wss.on("connection", (ws) => {
    clients.add(ws);
    send(ws, session.hello());
    ws.on("message", (raw) => {
      let msg: unknown;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!isClientMessage(msg)) return;
      const reply = session.handle(msg);
      if (reply) send(ws, reply);
    });
    ws.on("close", () => clients.delete(ws));
  });

  session.on("message", (msg) => {
    const data = JSON.stringify(msg);
    for (const ws of clients) if (ws.readyState === ws.OPEN) ws.send(data);
  });

  return new Promise<http.Server>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port, "0.0.0.0", () => resolve(server));
  });
}
