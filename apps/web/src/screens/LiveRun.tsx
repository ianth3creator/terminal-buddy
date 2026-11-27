import { useEffect, useRef, useState } from "react";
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
} from "@terminal-buddy/ui";
import type { Run } from "../demo";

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
  switch (run.state) {
    case "running":
      return [
        { value: run.progress === null ? "—" : `${Math.round(run.progress * 100)}%`, label: "Progress" },
        run.step
          ? { value: `${run.step.index}/${run.step.total}`, label: run.step.name }
          : { value: String(run.lines.length), label: "Lines" },
        { value: run.etaSeconds ? `~${Math.ceil(run.etaSeconds / 60)}m` : "—", label: "Left (est.)" },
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
    default:
      return [];
  }
}

export function LiveRun({ run, demo = true, embedded = false }: { run: Run; demo?: boolean; embedded?: boolean }) {
  const dial = useDialSize(embedded ? 248 : 280);
  const logRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const last = run.lines.slice(-2);
  const finished = run.state === "passed" || run.state === "failed";

  const copyError = async () => {
    const text = run.lines.filter((l) => l.tone === "err" || !l.tone).map((l) => l.text).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: leave the label as is */
    }
  };

  return (
    <div className={`relative mx-auto flex w-full max-w-[430px] flex-col ${embedded ? "" : "min-h-dvh"}`}>
      <main
        className="flex flex-1 flex-col px-5"
        style={{ paddingTop: embedded ? 28 : "max(20px, env(safe-area-inset-top))", paddingBottom: embedded ? 24 : 120 }}
      >
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13.5px] text-muted">
            <span className="h-2 w-2 rounded-full bg-passed" aria-hidden="true" />
            <span>{run.laptop} · connected</span>
            {demo && (
              <span className="rounded-full bg-white/60 px-2 py-0.5 text-[11.5px] font-medium text-muted">Demo data</span>
            )}
          </div>
          <GlassPanel radius="chip" className="!rounded-[14px] p-0">
            <button type="button" aria-label="Menu" className="grid h-11 w-11 place-items-center rounded-[14px] text-ink">
              <IconMenu />
            </button>
          </GlassPanel>
        </header>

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

        <TerminalPanel className="mt-3.5" label="Latest output" lines={last} />

        <div ref={logRef} className="mt-8 scroll-mt-6">
          <h2 className="mb-2.5 text-[16px] font-semibold tracking-[-0.01em]">Full log</h2>
          <TerminalPanel lines={run.lines} label={`${run.lines.length} lines`} />
        </div>
      </main>

      <div
        className={`${embedded ? "sticky" : "fixed"} inset-x-0 bottom-0 z-10 mx-auto w-full max-w-[430px] px-4`}
        style={{ paddingBottom: embedded ? 20 : "max(20px, env(safe-area-inset-bottom))" }}
      >
        <GlassPanel className="flex gap-2.5 p-2.5" style={{ background: "rgba(255,255,255,0.62)" }}>
          {run.state === "running" && (
            <>
              <Button variant="glass" block icon={<IconLog size={18} />} onClick={() => logRef.current?.scrollIntoView({ behavior: "smooth" })}>
                Full log
              </Button>
              <Button variant="primary" block icon={<IconStop size={18} />}>
                Stop run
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
                <Button variant="glass" block icon={<IconLog size={18} />} onClick={() => logRef.current?.scrollIntoView({ behavior: "smooth" })}>
                  Full log
                </Button>
              )}
              <Button variant="primary" block icon={<IconRerun size={18} />}>
                Re-run
              </Button>
            </>
          )}
          {run.state === "idle" && (
            <Button variant="primary" block icon={<IconLog size={18} />}>
              Saved commands
            </Button>
          )}
        </GlassPanel>
      </div>
    </div>
  );
}
