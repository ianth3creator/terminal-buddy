import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { LineBuffer, type ClientMessage, type RunEnd, type RunInfo, type ServerMessage } from "@terminal-buddy/protocol";
import type { Run } from "./demo";

export type Connection = "connecting" | "connected" | "reconnecting" | "unreachable";

const TOKEN_KEY = `tb:token:${location.host}`;

/**
 * The session token arrives in the QR link (?t=...). Keep it for reloads, then take it
 * out of the address bar so it is not left on screen or in a screenshot.
 */
export function readToken(): string | null {
  const url = new URL(location.href);
  const fromUrl = url.searchParams.get("t");
  if (fromUrl) {
    try {
      localStorage.setItem(TOKEN_KEY, fromUrl);
    } catch {
      /* storage blocked: the token still works for this page load */
    }
    url.searchParams.delete("t");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    return fromUrl;
  }
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

type LiveState = {
  laptop: string;
  run: RunInfo | null;
  progress: number | null;
  end: { status: RunEnd; exitCode: number | null; endedAt: number } | null;
  /** laptop clock minus phone clock, in ms */
  skew: number;
};

const MAX_LINES_SHOWN = 400;

/** Connects to the laptop agent and turns its stream into the `Run` the screen draws. */
export function useAgentRun(token: string) {
  const [conn, setConn] = useState<Connection>("connecting");
  const [state, setState] = useState<LiveState>({ laptop: "Your laptop", run: null, progress: null, end: null, skew: 0 });
  const buffer = useRef(new LineBuffer(2000));
  const ws = useRef<WebSocket | null>(null);
  // Output arrives often; redraw at most once per animation frame.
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

    const connect = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const socket = new WebSocket(`${proto}://${location.host}/ws?t=${encodeURIComponent(token)}`);
      ws.current = socket;

      socket.onopen = () => {
        attempt = 0;
        everConnected = true;
        setConn("connected");
      };
      socket.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMessage;
        } catch {
          return;
        }
        switch (msg.type) {
          case "hello": {
            buffer.current = new LineBuffer(2000);
            if (msg.run) buffer.current.push(msg.run.backlog);
            setState({
              laptop: msg.laptop,
              run: msg.run,
              progress: msg.run?.progress ?? null,
              end: msg.run?.end ?? null,
              skew: msg.now - Date.now(),
            });
            break;
          }
          case "run-start":
            buffer.current = new LineBuffer(2000);
            setState((s) => ({ ...s, run: msg.run, progress: null, end: null }));
            break;
          case "output":
            if (buffer.current.push(msg.data)) scheduleRedraw();
            break;
          case "progress":
            setState((s) => ({ ...s, progress: msg.value }));
            break;
          case "run-end":
            setState((s) => ({ ...s, end: { status: msg.status, exitCode: msg.exitCode, endedAt: msg.endedAt } }));
            break;
        }
      };
      socket.onclose = () => {
        if (closed) return;
        attempt += 1;
        setConn(!everConnected && attempt >= 3 ? "unreachable" : "reconnecting");
        retry = window.setTimeout(connect, Math.min(5000, 600 * attempt));
      };
    };

    connect();
    return () => {
      closed = true;
      window.clearTimeout(retry);
      ws.current?.close();
      cancelAnimationFrame(frame.current);
    };
  }, [token, scheduleRedraw]);

  // Tick the elapsed time while the run is going.
  const [now, setNow] = useState(() => Date.now());
  const running = !!state.run && !state.end;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const stop = useCallback(() => {
    if (!state.run) return;
    const msg: ClientMessage = { type: "stop", runId: state.run.id };
    ws.current?.send(JSON.stringify(msg));
  }, [state.run]);

  let run: Run | null = null;
  if (state.run) {
    const endMs = state.end?.endedAt ?? now + state.skew;
    const lines = buffer.current.snapshot();
    run = {
      title: state.run.title,
      command: state.run.command,
      laptop: state.laptop,
      state: state.end ? state.end.status : "running",
      seconds: Math.max(0, (endMs - state.run.startedAt) / 1000),
      progress: state.end ? null : state.progress,
      exitCode: state.end?.exitCode ?? undefined,
      warnings: lines.filter((l) => l.tone === "warn").length,
      lines: lines.slice(-MAX_LINES_SHOWN),
      totalLines: lines.length,
    };
  }

  return { conn, run, laptop: state.laptop, stop };
}
