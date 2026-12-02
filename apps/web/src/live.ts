import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  Box,
  LineBuffer,
  roomId,
  type ClientMessage,
  type RelayControl,
  type RunInfo,
  type RunResult,
  type SavedCommand,
  type ServerMessage,
  type ToLaptopEnvelope,
  type ToPhoneEnvelope,
} from "@terminal-buddy/protocol";
import type { Run } from "./demo";

export type Connection = "connecting" | "connected" | "reconnecting" | "unreachable" | "laptop-offline";
/** `base` (e.g. ws://127.0.0.1:4280) is for the desktop widget, which isn't served by the laptop's own server. */
export type Link = { kind: "local"; token: string; base?: string } | { kind: "relay"; secret: string };

const TOKEN_KEY = `tb:token:${location.host}`;
const PAIR_KEY = "tb:pair";

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: still works for this page load */
  }
}
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * How this phone reaches its laptop:
 *  - "#k=<secret>" (relay pairing QR): end-to-end encrypted through the relay, remembered.
 *  - "?t=<token>" (Wi-Fi / tunnel link): this laptop's local server, for this session.
 * Secrets are taken out of the address bar so they don't linger on screen or in screenshots.
 */
export function readLink(): Link | null {
  const url = new URL(location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const secret = hash.get("k");
  const token = url.searchParams.get("t");
  if (secret || token) {
    if (secret) store(PAIR_KEY, secret);
    if (token) store(TOKEN_KEY, token);
    url.searchParams.delete("t");
    history.replaceState(null, "", url.pathname + url.search);
  }
  if (token) return { kind: "local", token };
  if (secret) return { kind: "relay", secret };
  const savedToken = read(TOKEN_KEY);
  // A Wi-Fi token only makes sense on the laptop's own server (http); prefer the pairing elsewhere.
  if (savedToken && location.protocol === "http:") return { kind: "local", token: savedToken };
  const savedPair = read(PAIR_KEY);
  if (savedPair) return { kind: "relay", secret: savedPair };
  return savedToken ? { kind: "local", token: savedToken } : null;
}

export function forgetPairing() {
  try {
    localStorage.removeItem(PAIR_KEY);
  } catch {
    /* ignore */
  }
}

/** Everything known about one open `tb` on the laptop. */
type Term = {
  id: string;
  name: string;
  laptop: string;
  run: RunInfo | null;
  progress: number | null;
  end: RunResult | null;
  commands: SavedCommand[];
  push: { vapidKey: string; subscribed: boolean } | null;
  notice: string | null;
  starting: boolean;
  startingTimer?: number;
  /** laptop clock minus phone clock, in ms */
  skew: number;
  buffer: LineBuffer;
  /** When it first appeared: keeps the list order stable. */
  order: number;
};

let orderCounter = 0;

/**
 * One connection to the laptop: the relay (all of the laptop's tb terminals at once) or a
 * local server (one tb). Keeps per-terminal state and calls `onChange` when anything moves.
 */
class AgentClient {
  terminals = new Map<string, Term>();
  conn: Connection = "connecting";
  private socket: WebSocket | null = null;
  private box: Box | null = null;
  private closed = false;
  private attempt = 0;
  private everConnected = false;
  private retry: number | undefined;
  /** A local server serves one tb; remember its id from hello. */
  private localTid = "local";

  constructor(
    private readonly link: Link,
    private readonly onChange: () => void,
  ) {}

  start() {
    void this.connect();
    document.addEventListener("visibilitychange", this.onVisible);
  }

  close() {
    this.closed = true;
    window.clearTimeout(this.retry);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.socket?.close();
    for (const t of this.terminals.values()) window.clearTimeout(t.startingTimer);
  }

  // Phones suspend background tabs; reconnect as soon as the app is visible again.
  private onVisible = () => {
    if (document.visibilityState === "visible" && this.socket && this.socket.readyState > WebSocket.OPEN) {
      window.clearTimeout(this.retry);
      void this.connect();
    }
  };

  private term(id: string): Term {
    let t = this.terminals.get(id);
    if (!t) {
      t = {
        id,
        name: "Terminal",
        laptop: "Your laptop",
        run: null,
        progress: null,
        end: null,
        commands: [],
        push: null,
        notice: null,
        starting: false,
        skew: 0,
        buffer: new LineBuffer(2000),
        order: orderCounter++,
      };
      this.terminals.set(id, t);
    }
    return t;
  }

  private setConn(c: Connection) {
    this.conn = c;
    this.onChange();
  }

  private handle(tid: string, msg: ServerMessage) {
    const t = this.term(tid);
    switch (msg.type) {
      case "hello":
        t.buffer = new LineBuffer(2000);
        if (msg.run) t.buffer.push(msg.run.backlog);
        t.laptop = msg.laptop;
        t.name = msg.terminal?.name ?? msg.run?.title ?? "Terminal";
        t.run = msg.run;
        t.progress = msg.run?.progress ?? null;
        t.end = msg.run?.end ?? null;
        t.commands = msg.commands ?? [];
        t.push = msg.push ?? null;
        t.skew = msg.now - Date.now();
        this.conn = "connected";
        break;
      case "run-start":
        t.buffer = new LineBuffer(2000);
        t.run = msg.run;
        t.progress = null;
        t.end = null;
        t.notice = null;
        this.clearStarting(t);
        break;
      case "output":
        t.buffer.push(msg.data);
        break;
      case "progress":
        t.progress = msg.value;
        break;
      case "run-end": {
        const { type: _t, runId: _r, ...result } = msg;
        t.end = result;
        break;
      }
      case "commands":
        t.commands = msg.commands;
        break;
      case "notice":
        t.notice = msg.text;
        this.clearStarting(t);
        break;
    }
    this.onChange();
  }

  private clearStarting(t: Term) {
    t.starting = false;
    window.clearTimeout(t.startingTimer);
  }

  private async connect() {
    const link = this.link;
    if (link.kind === "relay") this.box ??= await Box.fromSecret(link.secret);
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const url =
      link.kind === "local"
        ? `${link.base ?? `${proto}://${location.host}`}/ws?t=${encodeURIComponent(link.token)}`
        : `${proto}://${location.host}/r/${await roomId(link.secret)}?role=phone`;
    if (this.closed) return;
    const ws = new WebSocket(url);
    this.socket = ws;

    ws.onopen = () => {
      this.attempt = 0;
      this.everConnected = true;
      if (link.kind === "local") this.setConn("connected");
    };
    ws.onmessage = async (ev) => {
      const text = String(ev.data);
      if (link.kind === "local") {
        try {
          const msg = JSON.parse(text) as ServerMessage;
          if (msg.type === "hello" && msg.terminal) {
            // Re-key the single terminal under its real id.
            const old = this.terminals.get(this.localTid);
            this.terminals.delete(this.localTid);
            this.localTid = msg.terminal.id;
            if (old) this.terminals.set(this.localTid, { ...old, id: this.localTid });
          }
          this.handle(this.localTid, msg);
        } catch {
          /* ignore */
        }
        return;
      }
      if (text.startsWith("{")) {
        try {
          const ctl = JSON.parse(text) as RelayControl;
          if (ctl.relay === "laptop-offline") {
            this.terminals.clear();
            this.setConn("laptop-offline");
          } else if (ctl.relay === "laptop-online" && this.conn === "laptop-offline") {
            this.setConn("connecting");
          } else if (ctl.relay === "terminal-offline" && ctl.tid) {
            this.terminals.delete(ctl.tid);
            this.onChange();
          }
        } catch {
          /* ignore */
        }
        return;
      }
      const opened = await this.box!.open<ToPhoneEnvelope | ServerMessage>(text, "to-phone");
      if (!opened) return;
      // Laptops on CLI 0.1.1 send bare messages (one terminal); newer ones wrap them.
      if ("t" in opened && "m" in opened) this.handle(opened.t, opened.m);
      else this.handle("default", opened as ServerMessage);
    };
    ws.onclose = () => {
      if (this.closed) return;
      this.attempt += 1;
      this.setConn(!this.everConnected && this.attempt >= 3 ? "unreachable" : "reconnecting");
      this.retry = window.setTimeout(() => void this.connect(), Math.min(5000, 600 * this.attempt));
    };
  }

  send(tid: string, m: ClientMessage) {
    const ws = this.socket;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (this.link.kind === "local") {
      ws.send(JSON.stringify(m));
      return;
    }
    const t = this.terminals.get(tid);
    const env: ToLaptopEnvelope = { t: tid, m, ts: Date.now() + (t?.skew ?? 0), n: crypto.randomUUID() };
    void this.box!.seal(env, "to-laptop").then((sealed) => ws.readyState === WebSocket.OPEN && ws.send(sealed));
  }

  start_(tid: string, commandId: string) {
    const t = this.terminals.get(tid);
    if (!t) return;
    t.starting = true;
    window.clearTimeout(t.startingTimer);
    t.startingTimer = window.setTimeout(() => {
      t.starting = false;
      t.notice = "Your laptop didn't answer. Check that tb is still running there, then try again.";
      this.onChange();
    }, 8000);
    this.onChange();
    this.send(tid, { type: "run", commandId });
  }

  clearNotice(tid: string) {
    const t = this.terminals.get(tid);
    if (t) {
      t.notice = null;
      this.onChange();
    }
  }
}

const MAX_LINES_SHOWN = 400;

/** What the screens draw for one terminal. */
export type TerminalView = {
  id: string;
  name: string;
  laptop: string;
  run: Run | null;
  /** Id of the run shown, for Stop. */
  runId: string | null;
  commands: SavedCommand[];
  push: { vapidKey: string; subscribed: boolean } | null;
  notice: string | null;
  starting: boolean;
};

function view(t: Term, now: number): TerminalView {
  let run: Run | null = null;
  if (t.run) {
    const endMs = t.end?.endedAt ?? now + t.skew;
    const lines = t.buffer.snapshot();
    run = {
      title: t.run.title,
      command: t.run.command,
      commandId: t.run.commandId,
      laptop: t.laptop,
      state: t.end ? t.end.status : "running",
      seconds: Math.max(0, (endMs - t.run.startedAt) / 1000),
      progress: t.end ? null : t.progress,
      exitCode: t.end?.exitCode ?? undefined,
      warnings: lines.filter((l) => l.tone === "warn").length,
      lines: lines.slice(-MAX_LINES_SHOWN),
      totalLines: lines.length,
      explanation: t.end?.explanation ?? undefined,
    };
  }
  return {
    id: t.id,
    name: t.name,
    laptop: t.laptop,
    run,
    runId: t.run?.id ?? null,
    commands: t.commands,
    push: t.push,
    notice: t.notice,
    starting: t.starting,
  };
}

const connRank: Record<Connection, number> = { connected: 4, connecting: 3, reconnecting: 2, "laptop-offline": 1, unreachable: 0 };

/**
 * Live state of every tb terminal reachable through `links` (the phone: one relay link;
 * the desktop widget: one local link per open tb), in the order they opened.
 */
export function useTerminals(links: Link[]) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const frame = useRef(0);
  const clients = useRef<{ link: Link; client: AgentClient }[]>([]);
  const key = JSON.stringify(links);

  useEffect(() => {
    const schedule = () => {
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        redraw();
      });
    };
    const made = links.map((link) => ({ link, client: new AgentClient(link, schedule) }));
    made.forEach((c) => c.client.start());
    clients.current = made;
    redraw();
    return () => {
      made.forEach((c) => c.client.close());
      cancelAnimationFrame(frame.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const all = clients.current.flatMap((c) => [...c.client.terminals.values()].map((t) => ({ t, client: c.client })));
  const anyRunning = all.some(({ t }) => t.run && !t.end);

  // Tick elapsed time while anything is running.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!anyRunning) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [anyRunning]);

  const owner = useCallback(
    (tid: string) => clients.current.find((c) => c.client.terminals.has(tid))?.client,
    [],
  );

  // Fixed order (the order terminals opened in): cards never swap places when a run ends.
  const terminals = all.sort((a, b) => a.t.order - b.t.order).map(({ t }) => view(t, now));

  const conn = clients.current.reduce<Connection>(
    (best, c) => (connRank[c.client.conn] > connRank[best] ? c.client.conn : best),
    clients.current.length ? "unreachable" : "connecting",
  );

  return {
    conn,
    terminals,
    stop: (tid: string, runId: string) => owner(tid)?.send(tid, { type: "stop", runId }),
    start: (tid: string, commandId: string) => owner(tid)?.start_(tid, commandId),
    send: (tid: string, m: ClientMessage) => owner(tid)?.send(tid, m),
    clearNotice: (tid: string) => owner(tid)?.clearNotice(tid),
  };
}

/**
 * Which terminal is shown big. The user's pick sticks; the screen never jumps on its own.
 * Without a pick (or when the picked one closes), it follows the first running terminal.
 */
export function useSelection(terminals: TerminalView[]) {
  const [picked, setPicked] = useState<string | null>(null);
  const ids = terminals.map((t) => t.id).join(",");
  const selected = useMemo(() => {
    if (picked && terminals.some((t) => t.id === picked)) return picked;
    return terminals[0]?.id ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, ids]);
  // Hold on to the automatic choice too, so a newly started run doesn't steal the screen.
  useEffect(() => {
    if (!picked && selected) setPicked(selected);
  }, [picked, selected]);
  return [selected, setPicked] as const;
}
