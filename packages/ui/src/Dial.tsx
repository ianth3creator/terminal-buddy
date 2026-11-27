import type { ReactNode } from "react";
import { stateColor, type RunState } from "./types";

/**
 * Progress ring around the status orb.
 * - progress 0..1 when the tool reports it
 * - progress null while running with no progress info: a slow indeterminate sweep
 * - finished runs show a full ring in the result colour
 */
export function Dial({
  state,
  progress,
  size = 280,
  children,
  label,
}: {
  state: RunState;
  progress: number | null;
  size?: number;
  children?: ReactNode;
  label: string;
}) {
  const stroke = 10;
  const r = (size - stroke) / 2 - 2;
  const finished = state === "passed" || state === "failed";
  const value = finished ? 1 : state === "idle" ? 0 : progress;
  const indeterminate = state === "running" && value === null;

  return (
    <div
      className="relative"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value === null ? undefined : Math.round(value * 100)}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth={stroke} />
        <g className={indeterminate ? "tb-dial-sweep" : undefined} style={{ transformOrigin: "50% 50%", transform: "rotate(-90deg)" }}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={stateColor[state]}
            strokeWidth={stroke}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={indeterminate ? 78 : 100 - (value ?? 0) * 100}
            style={{ transition: "stroke-dashoffset 600ms var(--ease-out-soft), stroke 400ms ease" }}
          />
        </g>
      </svg>
      <div className="absolute" style={{ inset: stroke + Math.round(size * 0.12) }}>
        {children}
      </div>
    </div>
  );
}
