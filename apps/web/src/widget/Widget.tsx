import { useEffect, useMemo, useState } from "react";
import {
  IconCheck,
  IconCross,
  IconPause,
  IconPulse,
  IconRerun,
  IconStop,
  StatusOrb,
  formatElapsed,
  isFinished,
  stateColor,
  stateInk,
  stateLabel,
  type RunState,
} from "@terminal-buddy/ui";
import { useSelection, useTerminals, type Link, type TerminalView } from "../live";

type Session = { port: number; token: string; id?: string; name?: string };

declare global {
  interface Window {
    /** Provided by the Electron preload script (apps/desktop). */
    tbWidget?: {
      onSessions?: (cb: (s: Session[]) => void) => void;
      /** Older desktop builds: one session. */
      onSession?: (cb: (s: Session | null) => void) => void;
      resize?: (height: number) => void;
      close: () => void;
    };
  }
}

const CARD_HEIGHT = 150;
const ROW_HEIGHT = 46;
const MAX_ROWS = 4;

/** Every open tb on this laptop: from Electron, or ?port=&token= when testing in a browser. */
function useSessions(): Session[] | undefined {
  const [sessions, setSessions] = useState<Session[] | undefined>(() => {
    const q = new URLSearchParams(location.search);
    const port = Number(q.get("port"));
    const token = q.get("token");
    return port && token ? [{ port, token }] : undefined;
  });
  useEffect(() => {
    const api = window.tbWidget;
    if (api?.onSessions) api.onSessions((s) => setSessions(s));
    else api?.onSession?.((s) => setSessions(s ? [s] : []));
  }, []);
  return sessions;
}

const stateIcon: Record<RunState, typeof IconCheck> = {
  running: IconPulse,
  passed: IconCheck,
  failed: IconCross,
  stopped: IconStop,
  idle: IconPause,
};

function IconButton({
  label,
  onClick,
  children,
  tone = "plain",
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  tone?: "plain" | "danger" | "primary";
  disabled?: boolean;
}) {
  const tones = {
    plain: "text-muted hover:bg-white/70 hover:text-ink",
    primary: "bg-ink text-white hover:bg-[#2c2842]",
    danger: "bg-failed-ink text-white",
  };
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`tb-no-drag grid h-8 w-8 place-items-center rounded-[10px] transition-[background-color,transform] duration-150 active:scale-[0.94] disabled:opacity-40 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

const closeWidget = () => (window.tbWidget ? window.tbWidget.close() : window.close());

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="tb-widget-card tb-drag flex h-full w-full flex-col overflow-hidden rounded-[18px]">{children}</div>;
}

function Waiting({ title, detail }: { title: string; detail: string }) {
  return (
    <Shell>
      <div className="flex min-h-0 flex-1 items-center gap-3 px-3 py-3">
        <div className="h-[64px] w-[64px] flex-none">
          <StatusOrb state="idle" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">{title}</div>
          <div className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted">{detail}</div>
        </div>
        <div className="self-start">
          <IconButton label="Close widget" onClick={closeWidget}>
            <IconCross size={16} />
          </IconButton>
        </div>
      </div>
    </Shell>
  );
}

/** The selected terminal, shown big. */
function BigCard({
  t,
  connected,
  onStop,
  onRerun,
  count,
}: {
  t: TerminalView;
  connected: boolean;
  onStop: () => void;
  onRerun: () => void;
  count: number;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(id);
  }, [armed]);
  const run = t.run;
  useEffect(() => setArmed(false), [run?.state, t.id]);

  const state: RunState = run?.state ?? "idle";
  const Icon = stateIcon[state];
  const finished = isFinished(state);
  const canRerun = finished && !!run?.commandId && t.commands.some((c) => c.id === run.commandId);
  const last = run ? [...run.lines].reverse().find((l) => l.text.trim()) : undefined;
  const pct = state === "running" ? (run?.progress ?? null) : finished ? 1 : 0;

  return (
    <div className="flex h-[150px] flex-none flex-col px-3 pb-2.5 pt-3">
      <div className="flex min-h-0 flex-1 items-center gap-3">
        <div className="h-[64px] w-[64px] flex-none">
          <StatusOrb state={state} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">
            {run?.title ?? t.name}
            {count > 1 && run && run.title !== t.name && <span className="font-normal text-muted"> · {t.name}</span>}
          </div>
          <div className="truncate font-mono text-[11.5px] text-muted">{run?.command ?? "Waiting for a run"}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: stateInk[state] }}>
            <Icon size={14} strokeWidth={2.3} />
            <span>{run ? stateLabel[state] : "Ready"}</span>
            {run && (
              <>
                <span className="font-normal text-muted">·</span>
                <span className="tb-num text-ink">{formatElapsed(run.seconds)}</span>
              </>
            )}
            {state === "running" && run?.progress != null && (
              <span className="tb-num font-normal text-muted">· {Math.round(run.progress * 100)}%</span>
            )}
            {!connected && <span className="font-normal text-muted">· reconnecting…</span>}
          </div>
        </div>
        <div className="flex flex-col gap-1 self-start">
          <IconButton label="Close widget" onClick={closeWidget}>
            <IconCross size={16} />
          </IconButton>
          {state === "running" && (
            <IconButton
              label={armed ? "Click again to stop" : "Stop run"}
              tone={armed ? "danger" : "plain"}
              disabled={!connected}
              onClick={() => (armed ? (setArmed(false), onStop()) : setArmed(true))}
            >
              <IconStop size={15} />
            </IconButton>
          )}
          {canRerun && (
            <IconButton label={t.starting ? "Starting…" : "Re-run"} tone="primary" disabled={t.starting || !connected} onClick={onRerun}>
              <IconRerun size={15} />
            </IconButton>
          )}
        </div>
      </div>
      <div className="mt-1.5 truncate font-mono text-[11px] text-muted" title={last?.text}>
        {armed ? "Click the stop button again to stop this run." : (t.notice ?? run?.explanation?.title ?? last?.text ?? "Waiting for output…")}
      </div>
      <div className="mt-1.5 h-[4px] overflow-hidden rounded-full bg-white/70" aria-hidden="true">
        <div
          className={`h-full rounded-full ${pct === null ? "tb-widget-indeterminate w-1/3" : ""}`}
          style={{
            background: stateColor[state],
            width: pct === null ? undefined : `${Math.max(pct ? 3 : 0, pct * 100)}%`,
            transition: "width 600ms var(--ease-out-soft), background-color 400ms ease",
          }}
        />
      </div>
    </div>
  );
}

/** Another open terminal, minimised to one row. Click to show it big. */
function Row({ t, onSelect }: { t: TerminalView; onSelect: () => void }) {
  const state: RunState = t.run?.state ?? "idle";
  const pct = state === "running" ? (t.run?.progress ?? null) : isFinished(state) ? 1 : 0;
  return (
    <button
      type="button"
      onClick={onSelect}
      title={`Show ${t.name}`}
      className="tb-no-drag flex h-[46px] w-full flex-none items-center gap-2.5 border-t border-white/60 px-3 text-left transition-colors hover:bg-white/45"
    >
      <span
        aria-hidden="true"
        className="h-3 w-3 flex-none rounded-full"
        style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${stateColor[state]} 60%)` }}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[12.5px]">
          <span className="truncate font-semibold">{t.name}</span>
          <span className="flex-none font-medium" style={{ color: stateInk[state] }}>
            {t.run ? stateLabel[state] : "Ready"}
          </span>
          {t.run && <span className="tb-num flex-none text-muted">{formatElapsed(t.run.seconds)}</span>}
        </span>
        <span className="mt-1 block h-[3px] overflow-hidden rounded-full bg-white/70">
          <span
            className={`block h-full rounded-full ${pct === null ? "tb-widget-indeterminate w-1/3" : ""}`}
            style={{ background: stateColor[state], width: pct === null ? undefined : `${Math.max(pct ? 3 : 0, pct * 100)}%` }}
          />
        </span>
      </span>
    </button>
  );
}

function LiveWidget({ links }: { links: Link[] }) {
  const { conn, terminals, stop, start } = useTerminals(links);
  const [selectedId, select] = useSelection(terminals);
  const current = terminals.find((t) => t.id === selectedId) ?? null;
  const others = terminals.filter((t) => t.id !== selectedId);
  const rows = Math.min(others.length, MAX_ROWS);

  // Grow the window to fit the rows (Electron keeps the bottom edge where it is).
  useEffect(() => {
    window.tbWidget?.resize?.(CARD_HEIGHT + rows * ROW_HEIGHT + (others.length > MAX_ROWS ? 8 : 0));
  }, [rows, others.length]);

  if (!current) return <Waiting title="Connecting…" detail="Looking for tb on this laptop." />;
  return (
    <Shell>
      <BigCard
        t={current}
        count={terminals.length}
        connected={conn === "connected"}
        onStop={() => current.runId && stop(current.id, current.runId)}
        onRerun={() => current.run?.commandId && start(current.id, current.run.commandId)}
      />
      {others.length > 0 && (
        <div className="tb-no-drag min-h-0 flex-1 overflow-y-auto" aria-label="Other open terminals">
          {others.map((t) => (
            <Row key={t.id} t={t} onSelect={() => select(t.id)} />
          ))}
        </div>
      )}
    </Shell>
  );
}

export function Widget() {
  const sessions = useSessions();
  const links = useMemo<Link[]>(
    () => (sessions ?? []).map((s) => ({ kind: "local", token: s.token, base: `ws://127.0.0.1:${s.port}` })),
    [sessions],
  );
  useEffect(() => {
    if (sessions && sessions.length === 0) window.tbWidget?.resize?.(CARD_HEIGHT);
  }, [sessions]);
  if (sessions === undefined) return <Waiting title="Terminal Buddy" detail="Starting…" />;
  if (!links.length) return <Waiting title="No run right now" detail='Start one in a terminal: tb run "npm run build"' />;
  return <LiveWidget links={links} />;
}
