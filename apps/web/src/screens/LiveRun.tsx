import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Button,
  Dial,
  GlassPanel,
  IconAlert,
  IconCopy,
  IconLog,
  IconMenu,
  IconRerun,
  IconStop,
  StatChip,
  StatusOrb,
  StatusPill,
  TerminalPanel,
  formatElapsed,
  isFinished,
} from "@terminal-buddy/ui";
import type { Run } from "../demo";
import type { Connection } from "../live";

function useDialSize(max = 280) {
  const [size, setSize] = useState(() => Math.min(max, Math.round(window.innerWidth * 0.7)));
  useEffect(() => {
    const on = () => setSize(Math.min(max, Math.round(window.innerWidth * 0.7)));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [max]);
  return size;
}

function stats(run: Run): { value: string; label: string }[] {
  const lines = String(run.totalLines ?? run.lines.length);
  switch (run.state) {
    case "running":
      return [
        { value: run.progress === null ? "—" : `${Math.round(run.progress * 100)}%`, label: "Progress" },
        run.step ? { value: `${run.step.index}/${run.step.total}`, label: run.step.name } : { value: lines, label: "Lines" },
        run.etaSeconds
          ? { value: `~${Math.ceil(run.etaSeconds / 60)}m`, label: "Left (est.)" }
          : { value: String(run.lines.filter((l) => l.tone === "warn").length), label: "Warnings" },
      ];
    case "failed":
      return [
        { value: formatElapsed(run.seconds), label: "Duration" },
        { value: String(run.exitCode ?? "—"), label: "Exit code" },
        { value: String(run.lines.filter((l) => l.tone === "err").length), label: "Error lines" },
      ];
    case "passed":
      return [
        { value: formatElapsed(run.seconds), label: "Duration" },
        { value: String(run.exitCode ?? 0), label: "Exit code" },
        { value: String(run.warnings ?? 0), label: "Warnings" },
      ];
    case "stopped":
      return [
        { value: formatElapsed(run.seconds), label: "Ran for" },
        { value: lines, label: "Lines" },
        { value: String(run.lines.filter((l) => l.tone === "err").length), label: "Error lines" },
      ];
    default:
      return [];
  }
}

const connectionText: Record<Connection, string> = {
  connecting: "connecting…",
  connected: "connected",
  reconnecting: "reconnecting…",
  unreachable: "can't reach laptop",
  "laptop-offline": "laptop offline",
};

/** Stop needs a second tap within 3 s, so a stray tap can't kill a long build. */
function useConfirm(onConfirm?: () => void) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(id);
  }, [armed]);
  return {
    armed,
    press: () => {
      if (!onConfirm) return;
      if (armed) {
        setArmed(false);
        onConfirm();
      } else setArmed(true);
    },
  };
}

export function LiveRun({
  run,
  demo = true,
  embedded = false,
  connection = "connected",
  onStop,
  onRerun,
  onMenu,
  notice,
  onDismissNotice,
  starting = false,
  strip,
}: {
  run: Run;
  demo?: boolean;
  embedded?: boolean;
  connection?: Connection;
  onStop?: () => void;
  /** Start this run's saved command again. Missing = no Re-run button. */
  onRerun?: () => void;
  /** Open the saved-commands sheet. */
  onMenu?: () => void;
  notice?: string | null;
  onDismissNotice?: () => void;
  /** A Run/Re-run was sent and the laptop hasn't answered yet. */
  starting?: boolean;
  /** Open terminals, shown above the run when there are several. */
  strip?: ReactNode;
}) {
  const canRerun = !!onRerun || demo;
  const dial = useDialSize(embedded ? 248 : 280);
  const logRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [stopSent, setStopSent] = useState(false);
  const confirm = useConfirm(
    onStop
      ? () => {
          setStopSent(true);
          onStop();
        }
      : undefined,
  );
  useEffect(() => setStopSent(false), [run.state]);
  // If a stop never gets an answer (lost connection), let the user try again.
  useEffect(() => {
    if (!stopSent) return;
    const id = window.setTimeout(() => setStopSent(false), 8000);
    return () => window.clearTimeout(id);
  }, [stopSent]);
  const offline = connection !== "connected";

  const last = run.lines.filter((l) => l.text.trim() !== "").slice(-2);
  const finished = isFinished(run.state);
  const total = run.totalLines ?? run.lines.length;

  const copyError = async () => {
    const errs = run.lines.filter((l) => l.tone === "err");
    const text = (errs.length ? errs : run.lines.slice(-30)).map((l) => l.text).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked (needs https on some phones): leave the label as is */
    }
  };
  const showLog = () => logRef.current?.scrollIntoView({ behavior: "smooth" });

  const dot =
    connection === "connected"
      ? "bg-passed"
      : connection === "unreachable" || connection === "laptop-offline"
        ? "bg-idle"
        : "bg-running animate-pulse";

  return (
    <div className={`relative mx-auto flex w-full max-w-[430px] flex-col ${embedded ? "" : "min-h-dvh"}`}>
      <main
        className="flex flex-1 flex-col px-5"
        style={{ paddingTop: embedded ? 28 : "max(20px, env(safe-area-inset-top))", paddingBottom: embedded ? 24 : 120 }}
      >
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 text-[13.5px] text-muted" aria-live="polite">
            <span className={`h-2 w-2 flex-none rounded-full ${dot}`} aria-hidden="true" />
            <span className="truncate">
              {run.laptop} · {connectionText[connection]}
            </span>
            {demo && (
              <span className="flex-none rounded-full bg-white/60 px-2 py-0.5 text-[11.5px] font-medium text-muted">Demo data</span>
            )}
          </div>
          <GlassPanel radius="chip" className="!rounded-[14px] p-0">
            <button
              type="button"
              aria-label="Saved commands and settings"
              onClick={onMenu}
              className="grid h-11 w-11 place-items-center rounded-[14px] text-ink"
            >
              <IconMenu />
            </button>
          </GlassPanel>
        </header>

        {strip}

        {notice && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-[14px] bg-[rgba(255,240,242,0.85)] px-3.5 py-2.5 text-[14px] text-failed-ink">
            <IconAlert size={18} className="mt-0.5 flex-none" />
            <span className="flex-1">{notice}</span>
            {onDismissNotice && (
              <button type="button" onClick={onDismissNotice} className="-my-1 px-1 font-medium underline underline-offset-2">
                OK
              </button>
            )}
          </div>
        )}

        <div className="mt-5">
          <h1 className="text-balance text-[24px] font-semibold leading-tight tracking-[-0.02em]">{run.title}</h1>
          <p className="mt-1 truncate font-mono text-[13px] text-muted">{run.command}</p>
        </div>

        <div className="relative mx-auto mt-6" style={{ width: dial }}>
          <Dial
            state={run.state}
            progress={run.progress}
            size={dial}
            label={run.progress === null ? `${run.state} run` : `${Math.round(run.progress * 100)} percent done`}
          >
            <StatusOrb state={run.state} seconds={run.state === "idle" ? undefined : run.seconds} />
          </Dial>
          <div className="absolute inset-x-0 -bottom-4 flex justify-center">
            <StatusPill state={run.state} seconds={run.state === "idle" ? undefined : run.seconds} />
          </div>
        </div>

        {run.state !== "idle" && (
          <div className="mt-10 grid grid-cols-3 gap-2.5">
            {stats(run).map((s) => (
              <StatChip key={s.label} value={s.value} label={s.label} />
            ))}
          </div>
        )}

        {run.explanation && (
          <GlassPanel
            tone="strong"
            className="mt-3.5 px-4.5 py-4"
            style={{ borderColor: "#f6b3be", background: "rgba(255,240,242,0.78)" }}
          >
            <h2 className="flex items-center gap-2 text-[16px] font-semibold text-failed-ink">
              <IconAlert size={19} />
              What went wrong
            </h2>
            <p className="mt-1.5 text-[15px] font-medium leading-snug">{run.explanation.title}</p>
            <p className="mt-1 text-[14.5px] leading-relaxed text-[#3a3550]">{run.explanation.body}</p>
            <p className="mt-2.5 text-[14px] text-muted">{run.explanation.fix}</p>
            {run.explanation.fixCommand && (
              <code className="mt-1.5 inline-block rounded-lg bg-white/80 px-2 py-1 font-mono text-[13px] text-ink">
                {run.explanation.fixCommand}
              </code>
            )}
            <p className="mt-3 text-[12px] text-muted">{run.explanation.source}</p>
          </GlassPanel>
        )}

        <TerminalPanel
          className="mt-3.5"
          label="Latest output"
          lines={last.length ? last : [{ text: "Waiting for output…", tone: "dim" }]}
        />

        <div ref={logRef} className="mt-8 scroll-mt-6">
          <h2 className="mb-2.5 text-[16px] font-semibold tracking-[-0.01em]">Full log</h2>
          <TerminalPanel
            lines={run.lines}
            label={total > run.lines.length ? `Newest ${run.lines.length} of ${total} lines` : `${total} lines`}
          />
        </div>
      </main>

      <div
        hidden={run.state === "idle" && !onMenu && !demo}
        className={`${embedded ? "sticky" : "fixed"} inset-x-0 bottom-0 z-10 mx-auto w-full max-w-[430px] px-4`}
        style={{ paddingBottom: embedded ? 20 : "max(20px, env(safe-area-inset-bottom))" }}
      >
        <GlassPanel className="flex gap-2.5 p-2.5" style={{ background: "rgba(255,255,255,0.62)" }}>
          {run.state === "running" && (
            <>
              <Button variant="glass" block icon={<IconLog size={18} />} onClick={showLog}>
                Full log
              </Button>
              <Button
                variant={confirm.armed ? "danger" : "primary"}
                block
                icon={<IconStop size={18} />}
                onClick={confirm.press}
                disabled={stopSent || offline}
                aria-live="polite"
              >
                {offline ? "Reconnecting…" : stopSent ? "Stopping…" : confirm.armed ? "Tap again to stop" : "Stop run"}
              </Button>
            </>
          )}
          {finished && (
            <>
              {run.state === "failed" ? (
                <Button variant="glass" block icon={<IconCopy size={18} />} onClick={copyError}>
                  {copied ? "Copied" : "Copy error"}
                </Button>
              ) : (
                <Button variant="glass" block icon={<IconLog size={18} />} onClick={showLog}>
                  Full log
                </Button>
              )}
              {canRerun ? (
                <Button variant="primary" block icon={<IconRerun size={18} />} onClick={onRerun} disabled={offline || starting}>
                  {offline ? "Reconnecting…" : starting ? "Starting…" : "Re-run"}
                </Button>
              ) : (
                run.state === "failed" && (
                  <Button variant="glass" block icon={<IconLog size={18} />} onClick={showLog}>
                    Full log
                  </Button>
                )
              )}
            </>
          )}
          {run.state === "idle" && onMenu && (
            <Button variant="primary" block icon={<IconLog size={18} />} onClick={onMenu}>
              Saved commands
            </Button>
          )}
        </GlassPanel>
      </div>
    </div>
  );
}
