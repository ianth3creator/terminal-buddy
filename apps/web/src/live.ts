import { useCallback, useEffect, useReducer, useRef, useState } from "react";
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

type LiveState = {
  laptop: string;
  run: RunInfo | null;
  progress: number | null;
  end: RunResult | null;
  commands: SavedCommand[];
  push: { vapidKey: string; subscribed: boolean } | null;
  notice: string | null;
  /** laptop clock minus phone clock, in ms */
  skew: number;
};

const MAX_LINES_SHOWN = 400;

/** Connects to the laptop (Wi-Fi or relay) and turns its stream into what the screen draws. */
export function useAgentRun(link: Link) {
  const [conn, setConn] = useState<Connection>("connecting");
  /** A Run/Re-run is on its way to the laptop: show it straight away, not after the round trip. */
  const [starting, setStarting] = useState(false);
  const [state, setState] = useState<LiveState>({
    laptop: "Your laptop",
    run: null,
    progress: null,
    end: null,
    commands: [],
    push: null,
    notice: null,
    skew: 0,
  });
  const buffer = useRef(new LineBuffer(2000));
  const sendRef = useRef<(m: ClientMessage) => void>(() => {});
  const skewRef = useRef(0);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const frame = useRef(0);
  const scheduleRedraw = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      redraw();
    });
  }, []);

  useEffect(() => {
    let closed = false;
    let attempt = 0;
    let everConnected = false;
    let retry: number | undefined;
    let socket: WebSocket | null = null;
    let box: Box | null = null;

    const onServerMessage = (msg: ServerMessage) => {
      switch (msg.type) {
        case "hello":
          buffer.current = new LineBuffer(2000);
          if (msg.run) buffer.current.push(msg.run.backlog);
          setConn("connected");
          setState((s) => ({
            ...s,
            laptop: msg.laptop,
            run: msg.run,
            progress: msg.run?.progress ?? null,
            end: msg.run?.end ?? null,
            commands: msg.commands ?? [],
            push: msg.push ?? null,
            skew: msg.now - Date.now(),
          }));
          skewRef.current = msg.now - Date.now();
          break;
        case "run-start":
          buffer.current = new LineBuffer(2000);
          setStarting(false);
          setState((s) => ({ ...s, run: msg.run, progress: null, end: null, notice: null }));
          break;
        case "output":
          if (buffer.current.push(msg.data)) scheduleRedraw();
          break;
        case "progress":
          setState((s) => ({ ...s, progress: msg.value }));
          break;
        case "run-end": {
          const { type: _t, runId: _r, ...result } = msg;
          setState((s) => ({ ...s, end: result }));
          break;
        }
        case "commands":
          setState((s) => ({ ...s, commands: msg.commands }));
          break;
        case "notice":
          setStarting(false);
          setState((s) => ({ ...s, notice: msg.text }));
          break;
      }
    };

    const connect = async () => {
      if (link.kind === "relay") box ??= await Box.fromSecret(link.secret);
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const url =
        link.kind === "local"
          ? `${link.base ?? `${proto}://${location.host}`}/ws?t=${encodeURIComponent(link.token)}`
          : `${proto}://${location.host}/r/${await roomId(link.secret)}?role=phone`;
      if (closed) return;
      const ws = new WebSocket(url);
      socket = ws;

      sendRef.current = (m) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (link.kind === "local") ws.send(JSON.stringify(m));
        else
          void box!
            .seal({ m, ts: Date.now() + skewRef.current, n: crypto.randomUUID() }, "to-laptop")
            .then((sealed) => ws.readyState === WebSocket.OPEN && ws.send(sealed));
      };

      ws.onopen = () => {
        attempt = 0;
        everConnected = true;
        if (link.kind === "local") setConn("connected");
      };
      ws.onmessage = async (ev) => {
        const text = String(ev.data);
        if (link.kind === "local") {
          try {
            onServerMessage(JSON.parse(text) as ServerMessage);
          } catch {
            /* ignore */
          }
          return;
        }
        if (text.startsWith("{")) {
          try {
            const ctl = JSON.parse(text) as RelayControl;
            if (ctl.relay === "laptop-offline") setConn("laptop-offline");
            if (ctl.relay === "laptop-online") setConn((c) => (c === "laptop-offline" ? "connecting" : c));
          } catch {
            /* ignore */
          }
          return;
        }
        const msg = await box!.open<ServerMessage>(text, "to-phone");
        if (msg) onServerMessage(msg);
      };
      ws.onclose = () => {
        if (closed) return;
        attempt += 1;
        setConn(!everConnected && attempt >= 3 ? "unreachable" : "reconnecting");
        retry = window.setTimeout(() => void connect(), Math.min(5000, 600 * attempt));
      };
    };

    void connect();
    // Phones suspend background tabs; reconnect as soon as the app is visible again.
    const onVisible = () => {
      if (document.visibilityState === "visible" && socket && socket.readyState > WebSocket.OPEN) {
        window.clearTimeout(retry);
        void connect();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      closed = true;
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.close();
      cancelAnimationFrame(frame.current);
    };
  }, [link, scheduleRedraw]);

  // Tick the elapsed time while a run is going.
  const [now, setNow] = useState(() => Date.now());
  const running = !!state.run && !state.end;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const send = useCallback((m: ClientMessage) => sendRef.current(m), []);
  const stop = useCallback(() => state.run && send({ type: "stop", runId: state.run.id }), [send, state.run]);
  const start = useCallback(
    (commandId: string) => {
      setStarting(true);
      send({ type: "run", commandId });
    },
    [send],
  );
  useEffect(() => {
    if (!starting) return;
    const id = window.setTimeout(() => {
      setStarting(false);
      setState((s) => ({ ...s, notice: "Your laptop didn't answer. Check that tb is still running there, then try again." }));
    }, 8000);
    return () => window.clearTimeout(id);
  }, [starting]);
  const clearNotice = useCallback(() => setState((s) => ({ ...s, notice: null })), []);

  let run: Run | null = null;
  if (state.run) {
    const endMs = state.end?.endedAt ?? now + state.skew;
    const lines = buffer.current.snapshot();
    run = {
      title: state.run.title,
      command: state.run.command,
      commandId: state.run.commandId,
      laptop: state.laptop,
      state: state.end ? state.end.status : "running",
      seconds: Math.max(0, (endMs - state.run.startedAt) / 1000),
      progress: state.end ? null : state.progress,
      exitCode: state.end?.exitCode ?? undefined,
      warnings: lines.filter((l) => l.tone === "warn").length,
      lines: lines.slice(-MAX_LINES_SHOWN),
      totalLines: lines.length,
      explanation: state.end?.explanation ?? undefined,
    };
  }

  return {
    conn,
    run,
    starting,
    laptop: state.laptop,
    commands: state.commands,
    push: state.push,
    notice: state.notice,
    clearNotice,
    stop,
    start,
    send,
  };
}
