import { DurableObject } from "cloudflare:workers";

type Env = { ROOMS: DurableObjectNamespace<Room> };
type Role = "laptop" | "phone";

const ROOM_ID = /^[A-Za-z0-9_-]{16,64}$/;
const TERMINAL_ID = /^[A-Za-z0-9_-]{4,40}$/;
const MAX_FRAME = 1_000_000;
const MAX_PHONES = 8;
const MAX_TERMINALS = 12;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/r\/([^/]+)$/);
    if (!m) return new Response("Not found", { status: 404 });
    const room = m[1]!;
    const role = url.searchParams.get("role");
    const tid = url.searchParams.get("tid") ?? "default";
    if (!ROOM_ID.test(room) || (role !== "laptop" && role !== "phone") || (role === "laptop" && !TERMINAL_ID.test(tid)))
      return new Response("Bad request", { status: 400 });
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    // One Durable Object per pairing. The room id is a hash of the pairing secret, never the secret.
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req);
  },
} satisfies ExportedHandler<Env>;

/**
 * A room forwards sealed frames: every laptop terminal → every phone, phone → every terminal
 * (each tb ignores frames addressed to another terminal). Several `tb` terminals of one laptop
 * share a room, each tagged with its own terminal id.
 * Uses WebSocket hibernation, so an idle room costs nothing and holds no data.
 */
export class Room extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const params = new URL(req.url).searchParams;
    const role = params.get("role") as Role;
    const tid = params.get("tid") ?? "default";
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];

    if (role === "laptop") {
      // The same terminal reconnecting (e.g. after a network change) replaces its old socket.
      for (const old of this.ctx.getWebSockets(`t:${tid}`)) old.close(4000, "replaced");
      if (this.ctx.getWebSockets("laptop").length >= MAX_TERMINALS + 1) return new Response("Too many terminals", { status: 429 });
      this.ctx.acceptWebSocket(server, ["laptop", `t:${tid}`]);
      this.control("phone", { relay: "laptop-online" });
    } else {
      if (this.ctx.getWebSockets("phone").length >= MAX_PHONES) return new Response("Too many phones", { status: 429 });
      this.ctx.acceptWebSocket(server, ["phone"]);
      const online = this.ctx.getWebSockets("laptop").length > 0;
      server.send(JSON.stringify({ relay: online ? "laptop-online" : "laptop-offline" }));
      this.control("laptop", { relay: "phone-joined", phones: this.ctx.getWebSockets("phone").length });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== "string" || message.length > MAX_FRAME) return;
    // Only sealed frames are forwarded; plain JSON is reserved for the relay's own control frames.
    if (message.startsWith("{")) return;
    const from = this.ctx.getTags(ws)[0] as Role;
    for (const peer of this.ctx.getWebSockets(from === "laptop" ? "phone" : "laptop")) {
      try {
        peer.send(message);
      } catch {
        /* peer went away */
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    const tags = this.ctx.getTags(ws);
    if (tags[0] === "laptop" && code !== 4000) {
      const tid = tags.find((t) => t.startsWith("t:"))?.slice(2);
      this.control("phone", { relay: "terminal-offline", tid });
      const left = this.ctx.getWebSockets("laptop").filter((s) => s !== ws).length;
      if (left === 0) this.control("phone", { relay: "laptop-offline" });
    }
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, "bye");
    } catch {
      /* already closed */
    }
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws, 1011);
  }

  private control(to: Role, msg: { relay: string; phones?: number; tid?: string }) {
    const text = JSON.stringify(msg);
    for (const s of this.ctx.getWebSockets(to)) {
      try {
        s.send(text);
      } catch {
        /* ignore */
      }
    }
  }
}
