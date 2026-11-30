import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Button,
  Dial,
  GlassPanel,
  IconCopy,
  IconLog,
  IconRerun,
  StatChip,
  StatusOrb,
  StatusPill,
  TerminalPanel,
  type RunState,
} from "@terminal-buddy/ui";
import { demoRuns, useTickingRun, type Run } from "./demo";
import { LiveRun } from "./screens/LiveRun";

const swatches: { group: string; items: { name: string; hex: string; dark?: boolean }[] }[] = [
  {
    group: "Ground",
    items: [
      { name: "Lavender", hex: "#EEE8FF" },
      { name: "Peach", hex: "#FFEDE4" },
      { name: "Mint", hex: "#E6F8F1" },
    ],
  },
  {
    group: "Run states",
    items: [
      { name: "Running", hex: "#F5B83D" },
      { name: "Passed", hex: "#34C38F" },
      { name: "Failed", hex: "#F2647A" },
    ],
  },
  {
    group: "Soft 3D accents",
    items: [
      { name: "Lilac", hex: "#B8A6FF" },
      { name: "Sky", hex: "#9ED8FF" },
      { name: "Apricot", hex: "#FFC2A8" },
    ],
  },
  {
    group: "Ink and terminal",
    items: [
      { name: "Ink", hex: "#1E1B2E", dark: true },
      { name: "Muted", hex: "#6B6880", dark: true },
      { name: "Plum glass", hex: "#2A2540", dark: true },
    ],
  },
];

const states: RunState[] = ["running", "passed", "failed", "stopped", "idle"];
const stateNames: Record<RunState, string> = { running: "Running", passed: "Passed", failed: "Failed", stopped: "Stopped", idle: "Idle" };

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-12 first:mt-0">
      <h2 className="text-[20px] font-semibold tracking-[-0.02em]">{title}</h2>
      {note && <p className="mt-1 max-w-[60ch] text-[14.5px] leading-relaxed text-muted">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <GlassPanel radius="chip" className="inline-grid grid-flow-col gap-1 p-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-10 rounded-[12px] px-3.5 text-[14px] font-medium transition-[background-color,box-shadow,color] duration-200 ${
            value === o.value ? "bg-white text-ink shadow-[0_4px_12px_rgba(120,100,180,0.16)]" : "text-muted hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </GlassPanel>
  );
}

/** Plays a short running → failed run so the orb's settle can be seen. */
function usePlayback(setRun: (r: Run) => void) {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(timer.current), []);
  return () => {
    window.clearInterval(timer.current);
    let p = 0.52;
    let sec = 700;
    setRun({ ...demoRuns.running, progress: p, seconds: sec });
    timer.current = window.setInterval(() => {
      p += 0.06;
      sec += 37;
      if (p >= 0.88) {
        window.clearInterval(timer.current);
        setRun(demoRuns.failed);
        return;
      }
      setRun({ ...demoRuns.running, progress: p, seconds: sec, etaSeconds: Math.max(60, 420 - (sec - 768)) });
    }, 450);
  };
}

export function StyleBoard() {
  const [run, setRun] = useState<Run>(demoRuns.running);
  const play = usePlayback(setRun);
  const live = useTickingRun(run);

  return (
    <div className="mx-auto grid max-w-[1180px] gap-x-14 gap-y-12 px-4 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_460px] lg:py-16">
      <div className="min-w-0">
        <header>
          <h1 className="text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[44px]">Terminal Buddy style board</h1>
          <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-muted">
            Light pastel, soft 3D and frosted glass. Every piece below is the real component from{" "}
            <code className="rounded-md bg-white/70 px-1.5 py-0.5 text-[14px] text-ink">packages/ui</code>, and the phone on the
            right is the live-run screen built from them.
          </p>
        </header>

        <div className="mt-12">
          <Section title="Colour" note="Run states always pair colour with an icon and a word, so nobody has to tell yellow from green to read a build.">
            <div className="grid gap-6 sm:grid-cols-2">
              {swatches.map((g) => (
                <div key={g.group}>
                  <h3 className="text-[13.5px] font-medium text-muted">{g.group}</h3>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {g.items.map((s) => (
                      <div key={s.name}>
                        <div className="h-16 rounded-[14px] border border-white/80 shadow-[0_8px_20px_rgba(120,100,180,0.12)]" style={{ background: s.hex }} />
                        <div className="mt-1.5 text-[13px] font-medium">{s.name}</div>
                        <div className="tb-num font-mono text-[12px] text-muted">{s.hex}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Type" note="Geist for the interface. JetBrains Mono only for real commands and terminal output.">
            <GlassPanel className="space-y-3 p-6">
              <div className="text-[34px] font-semibold leading-tight tracking-[-0.03em]">Android release build</div>
              <div className="text-[24px] font-semibold tracking-[-0.02em]">Build failed after 18:02</div>
              <div className="text-[16px] leading-relaxed">Two libraries pull in different versions of Google Play Services.</div>
              <div className="text-[13.5px] text-muted">My laptop · connected</div>
              <div className="font-mono text-[13px]">eas build --platform android</div>
            </GlassPanel>
          </Section>

          <Section title="Status orb" note="Soft 3D, rendered with React Three Fiber. It breathes while running and settles with one soft bounce when the run ends.">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {states.map((s) => (
                <GlassPanel key={s} className="flex flex-col items-center gap-4 px-3 py-5">
                  <Dial state={s} progress={s === "running" ? 0.64 : null} size={132} label={`${stateNames[s]} example`}>
                    <StatusOrb state={s} />
                  </Dial>
                  <StatusPill state={s} />
                </GlassPanel>
              ))}
            </div>
          </Section>

          <Section title="Glass and terminal panels" note="White glass for status and controls; deep plum glass so log text stays readable on a bright screen.">
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              <GlassPanel className="p-5">
                <h3 className="text-[16px] font-semibold">Glass panel</h3>
                <p className="mt-1 text-[14.5px] leading-relaxed text-muted">55% white, 24px blur, a bright 1px edge and a soft lilac shadow.</p>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <StatChip value="64%" label="Progress" />
                  <StatChip value="3/5" label="Bundling" />
                  <StatChip value="~7m" label="Left (est.)" />
                </div>
              </GlassPanel>
              <TerminalPanel label="Terminal panel" lines={demoRuns.failed.lines.slice(-6)} />
            </div>
          </Section>

          <Section title="Buttons" note="52px tall, so every action is an easy thumb target. Press feedback is a quick scale to 97%.">
            <div className="flex flex-wrap gap-3">
              <Button icon={<IconRerun size={18} />}>Re-run</Button>
              <Button variant="glass" icon={<IconLog size={18} />}>
                Full log
              </Button>
              <Button variant="glass" icon={<IconCopy size={18} />}>
                Copy error
              </Button>
              <Button variant="danger">Stop and discard</Button>
              <Button disabled icon={<IconRerun size={18} />}>
                Re-run
              </Button>
            </div>
          </Section>
        </div>
      </div>

      <aside className="lg:sticky lg:top-10 lg:self-start">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Run state"
            value={run.state}
            options={states.map((s) => ({ value: s, label: stateNames[s] }))}
            onChange={(s) => setRun(demoRuns[s])}
          />
          <Button variant="glass" className="!h-12" onClick={play}>
            Play a failure
          </Button>
        </div>
        <div className="mx-auto mt-5 h-[820px] w-full max-w-[400px] overflow-y-auto overflow-x-hidden rounded-[44px] border-[10px] border-white/80 shadow-[0_40px_90px_rgba(120,100,180,0.28)]" style={{ background: "var(--ground)" }}>
          <LiveRun run={live} embedded />
        </div>
      </aside>
    </div>
  );
}
