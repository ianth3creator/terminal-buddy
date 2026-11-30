import { IconCheck, IconCross, IconPause, IconPulse, IconStop } from "./icons";
import { formatElapsed, stateLabel, type RunState } from "./types";

const ink: Record<RunState, string> = {
  running: "text-running-ink",
  passed: "text-passed-ink",
  failed: "text-failed-ink",
  stopped: "text-[#4a3a8f]",
  idle: "text-idle-ink",
};

const icon: Record<RunState, typeof IconCheck> = {
  running: IconPulse,
  passed: IconCheck,
  failed: IconCross,
  stopped: IconStop,
  idle: IconPause,
};

/** State is carried by icon + word + colour, never colour alone. */
export function StatusPill({ state, seconds, className = "" }: { state: RunState; seconds?: number; className?: string }) {
  const Glyph = icon[state];
  return (
    <span
      role="status"
      className={`tb-glass inline-flex h-10 items-center gap-2 rounded-full pl-3 pr-4 text-[15px] font-semibold ${ink[state]} ${className}`}
      style={{ background: "var(--glass-fill-strong)" }}
    >
      <Glyph size={18} strokeWidth={2.2} />
      <span>{stateLabel[state]}</span>
      {seconds !== undefined && (
        <>
          <span aria-hidden="true" className="text-muted">·</span>
          <span className="tb-num text-ink">{formatElapsed(seconds)}</span>
        </>
      )}
    </span>
  );
}
