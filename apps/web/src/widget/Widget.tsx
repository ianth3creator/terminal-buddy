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
import { useAgentRun, type Link } from "../live";

type Session = { port: number; token: string } | null;

declare global {
  interface Window {
    /** Provided by the Electron preload script (apps/desktop). */
    tbWidget?: {
      onSession: (cb: (s: Session) => void) => void;
      close: () => void;
    };
  }
}

/** Where the current tb session is: from Electron, or ?port=&token= when testing in a browser. */
function useSession(): Session | undefined {
  const [session, setSession] = useState<Session | undefined>(() => {
    const q = new URLSearchParams(location.search);
    const port = Number(q.get("port"));
    const token = q.get("token");
    return port && token ? { port, token } : undefined;
  });
  useEffect(() => {
    window.tbWidget?.onSession((s) => setSession(s));
  }, []);
  return session;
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

function Card({ children }: { children: React.ReactNode }) {
  return <div className="tb-widget-card tb-drag flex h-full w-full flex-col overflow-hidden rounded-[18px] px-3 pb-2.5 pt-3">{children}</div>;
}

function Waiting({ title, detail }: { title: string; detail: string }) {
  return (
    <Card>
      <div className="flex min-h-0 flex-1 items-center gap-3">
        <div className="h-[64px] w-[64px] flex-none">
          <StatusOrb state="idle" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">{title}</div>
          <div className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted">{detail}</div>
        </div>
        <div className="self-start">
          <IconButton label="Close widget" onClick={() => window.tbWidget?.close() ?? window.close()}>
            <IconCross size={16} />
          </IconButton>
        </div>
      </div>
    </Card>
  );
}

function LiveWidget({ link }: { link: Link }) {
  const { conn, run, commands, stop, start, starting } = useAgentRun(link);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(id);
  }, [armed]);
  useEffect(() => setArmed(false), [run?.state]);

  if (conn !== "connected" && !run) return <Waiting title="Connecting…" detail="Looking for tb on this laptop." />;
  if (!run) return <Waiting title="Ready" detail="Start a run with tb run, or from your phone." />;

  const Icon = stateIcon[run.state];
  const finished = isFinished(run.state);
  const canRerun = finished && !!run.commandId && commands.some((c) => c.id === run.commandId);
  const last = [...run.lines].reverse().find((l) => l.text.trim());
  const pct = run.state === "running" ? run.progress : finished ? 1 : 0;

  return (
    <Card>
      <div className="flex min-h-0 flex-1 items-center gap-3">
        <div className="h-[64px] w-[64px] flex-none">
          <StatusOrb state={run.state} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">{run.title}</div>
          <div className="truncate font-mono text-[11.5px] text-muted">{run.command}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: stateInk[run.state] }}>
            <Icon size={14} strokeWidth={2.3} />
            <span>{stateLabel[run.state]}</span>
            <span className="font-normal text-muted">·</span>
            <span className="tb-num text-ink">{formatElapsed(run.seconds)}</span>
            {run.state === "running" && run.progress !== null && (
              <span className="tb-num font-normal text-muted">· {Math.round(run.progress * 100)}%</span>
            )}
            {conn !== "connected" && <span className="font-normal text-muted">· reconnecting…</span>}
          </div>
        </div>
        <div className="flex flex-col gap-1 self-start">
          <IconButton label="Close widget" onClick={() => window.tbWidget?.close() ?? window.close()}>
            <IconCross size={16} />
          </IconButton>
          {run.state === "running" && (
            <IconButton
              label={armed ? "Click again to stop" : "Stop run"}
              tone={armed ? "danger" : "plain"}
              disabled={conn !== "connected"}
              onClick={() => (armed ? (setArmed(false), stop()) : setArmed(true))}
            >
              <IconStop size={15} />
            </IconButton>
          )}
          {canRerun && (
            <IconButton label={starting ? "Starting…" : "Re-run"} tone="primary" disabled={starting || conn !== "connected"} onClick={() => start(run.commandId!)}>
              <IconRerun size={15} />
            </IconButton>
          )}
        </div>
      </div>
      <div className="mt-1.5 truncate font-mono text-[11px] text-muted" title={last?.text}>
        {armed ? "Click the stop button again to stop this run." : run.explanation?.title ?? last?.text ?? "Waiting for output…"}
      </div>
      <div className="mt-1.5 h-[4px] overflow-hidden rounded-full bg-white/70" aria-hidden="true">
        <div
          className={`h-full rounded-full ${pct === null ? "tb-widget-indeterminate w-1/3" : ""}`}
          style={{
            background: stateColor[run.state],
            width: pct === null ? undefined : `${Math.max(3, pct * 100)}%`,
            transition: "width 600ms var(--ease-out-soft), background-color 400ms ease",
          }}
        />
      </div>
    </Card>
  );
}

export function Widget() {
  const session = useSession();
  const link = useMemo<Link | null>(
    () => (session ? { kind: "local", token: session.token, base: `ws://127.0.0.1:${session.port}` } : null),
    [session],
  );
  if (session === undefined) return <Waiting title="Terminal Buddy" detail="Starting…" />;
  if (!link) return <Waiting title="No run right now" detail='Start one in a terminal: tb run "npm run build"' />;
  return <LiveWidget key={`${session!.port}:${session!.token}`} link={link} />;
}
