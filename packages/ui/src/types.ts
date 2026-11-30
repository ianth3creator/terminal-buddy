export type RunState = "running" | "passed" | "failed" | "stopped" | "idle";

export const isFinished = (s: RunState) => s === "passed" || s === "failed" || s === "stopped";

export const stateLabel: Record<RunState, string> = {
  running: "Running",
  passed: "Passed",
  failed: "Failed",
  stopped: "Stopped",
  idle: "Idle",
};

/** Fill colours for the orb and ring (tokens.css mirrors these). */
export const stateColor: Record<RunState, string> = {
  running: "#f5b83d",
  passed: "#34c38f",
  failed: "#f2647a",
  stopped: "#b8a6ff",
  idle: "#b7b3c9",
};

/** Darker state shades that read on the pastel orb and on white glass. */
export const stateInk: Record<RunState, string> = {
  running: "#7a4f00",
  passed: "#0f6345",
  failed: "#8f1d32",
  stopped: "#4a3a8f",
  idle: "#55516a",
};

export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
