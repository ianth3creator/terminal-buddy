import WebSocket from "ws";
import { Box, isClientMessage, newSecret, roomId, type RelayControl, type ToLaptopEnvelope, type ToPhoneEnvelope } from "@terminal-buddy/protocol";
import type { Session } from "./session.js";
import { saveState, type State } from "./state.js";

/** The hosted relay. Override with TB_RELAY=https://your-relay.example (self-hosting). */
export const DEFAULT_RELAY = process.env.TB_RELAY || "https://terminal-buddy.terminal-buddy-relay.workers.dev";

/** Phone link with the pairing secret in the #fragment, which browsers never send to servers. */
export function pairLink(state: State, opts: { reset?: boolean } = {}): string {
  if (!state.pairing || opts.reset || state.pairing.relay !== DEFAULT_RELAY) {
    state.pairing = { relay: DEFAULT_RELAY, secret: newSecret(), createdAt: Date.now() };
    if (opts.reset) state.subscriptions = [];
    saveState(state);
  }
  return `${state.pairing.relay}/#k=${state.pairing.secret}`;
}

type RelayStart =
  | { ok: true; firstTime: boolean; pairLink: string; appUrl: string }
  | { ok: false; reason: string };

/**
 * Connects this laptop to the relay as the "laptop" side of its room and keeps reconnecting.
 * Everything sent is sealed with the pairing key; the relay only sees ciphertext.
 */
export async function startRelay(session: Session, state: State): Promise<RelayStart> {
  const firstTime = !state.pairing || state.pairing.relay !== DEFAULT_RELAY;
  const link = pairLink(state);
  const { relay, secret } = state.pairing!;
  const box = await Box.fromSecret(secret);
  const room = await roomId(secret);
  const tid = session.terminal.id;
  const wsUrl = `${relay.replace(/^http/, "ws")}/r/${room}?role=laptop&tid=${encodeURIComponent(tid)}`;

  let ws: WebSocket | null = null;
  let attempt = 0;
  const seen = new Set<string>();

  const send = async (msg: unknown) => {
    if (ws?.readyState !== WebSocket.OPEN) return;
    const envelope: ToPhoneEnvelope = { t: tid, m: msg as ToPhoneEnvelope["m"] };
    const sealed = await box.seal(envelope, "to-phone");
    ws.send(sealed);
  };

  session.on("message", (msg) => void send(msg));

  const connect = (): Promise<boolean> =>
    new Promise((resolve) => {
      const socket = new WebSocket(wsUrl, { handshakeTimeout: 8000 });
      ws = socket;
      let opened = false;
      socket.on("open", () => {
        opened = true;
        attempt = 0;
        resolve(true);
        void send(session.hello());
      });
      socket.on("message", async (raw) => {
        const text = String(raw);
        if (text.startsWith("{")) {
          // A plain control frame from the relay itself.
          try {
            const ctl = JSON.parse(text) as RelayControl;
            if (ctl.relay === "phone-joined") void send(session.hello());
          } catch {
            /* ignore */
          }
          return;
        }
        const env = await box.open<ToLaptopEnvelope>(text, "to-laptop");
        if (!env || typeof env.ts !== "number" || typeof env.n !== "string") return;
        // Every tb of this laptop hears every phone frame; act only on our own.
        if (env.t !== tid) return;
        // Drop stale or replayed commands (the relay could try to resend an old "run").
        if (Math.abs(Date.now() - env.ts) > 120_000 || seen.has(env.n)) return;
        seen.add(env.n);
        if (seen.size > 500) seen.clear();
        if (!isClientMessage(env.m)) return;
        const reply = session.handle(env.m);
        if (reply) void send(reply);
      });
      socket.on("error", () => {
        /* handled by close */
      });
      socket.on("close", () => {
        if (!opened) resolve(false);
        ws = null;
        attempt += 1;
        setTimeout(() => void connect(), Math.min(15_000, 1000 * attempt));
      });
    });

  const ok = await Promise.race([connect(), new Promise<boolean>((r) => setTimeout(() => r(false), 10_000))]);
  if (!ok) return { ok: false, reason: `can't reach ${relay}` };
  return { ok: true, firstTime, pairLink: link, appUrl: relay };
}
