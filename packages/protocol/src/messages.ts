/**
 * Messages between the laptop agent and the phone.
 * Phase 1: plain JSON over a local WebSocket. Phase 2 wraps these in end-to-end encryption.
 */

export const PROTOCOL_VERSION = 1;

/** How a run ended. "stopped" means someone pressed Stop (phone or laptop). */
export type RunEnd = "passed" | "failed" | "stopped";

export type RunInfo = {
  id: string;
  /** Short name for the screen, e.g. the project folder. */
  title: string;
  /** The command exactly as started, e.g. "npm run build". */
  command: string;
  startedAt: number;
};

export type Progress = {
  /** 0..1, or null when the tool does not report progress. */
  value: number | null;
};

export type RunSnapshot = RunInfo & {
  /** Recent raw output (with ANSI codes) so a phone joining mid-run can catch up. */
  backlog: string;
  progress: number | null;
  end?: { status: RunEnd; exitCode: number | null; endedAt: number };
};

/** Agent → phone */
export type ServerMessage =
  /** `now` is the laptop clock, so the phone can correct for clock differences. */
  | { type: "hello"; v: number; laptop: string; now: number; run: RunSnapshot | null }
  | { type: "run-start"; run: RunInfo }
  | { type: "output"; runId: string; data: string }
  | { type: "progress"; runId: string; value: number | null }
  | { type: "run-end"; runId: string; status: RunEnd; exitCode: number | null; endedAt: number };

/**
 * Phone → agent. The phone can only act on runs the laptop started; it can never send
 * free-form input to the shell (SCOPE.md: "No free typing, ever").
 */
export type ClientMessage = { type: "stop"; runId: string };

export function isClientMessage(x: unknown): x is ClientMessage {
  return (
    typeof x === "object" &&
    x !== null &&
    (x as { type?: unknown }).type === "stop" &&
    typeof (x as { runId?: unknown }).runId === "string"
  );
}
