/**
 * Messages between the laptop agent and the phone.
 * On Wi-Fi/tunnel links they travel as JSON; through the relay they are end-to-end encrypted.
 */

export const PROTOCOL_VERSION = 2;

/** How a run ended. "stopped" means someone pressed Stop (phone or laptop). */
export type RunEnd = "passed" | "failed" | "stopped";

/**
 * A command the phone is allowed to start. Only the laptop defines these
 * (terminal-buddy.config.json, or the command typed with `tb run`).
 */
export type SavedCommand = { id: string; name: string; run: string };

/** One open `tb` on the laptop. `name` is usually the project folder. */
export type TerminalInfo = { id: string; name: string };

/**
 * Through the relay, every sealed frame is an envelope naming its terminal:
 *  laptop → phone: { t: terminalId, m: ServerMessage }
 *  phone → laptop: { t: terminalId, m: ClientMessage, ts, n }   (ts/n: replay protection)
 */
export type ToPhoneEnvelope = { t: string; m: ServerMessage };
export type ToLaptopEnvelope = { t: string; m: ClientMessage; ts: number; n: string };

export type Explanation = {
  title: string;
  body: string;
  fix: string;
  fixCommand?: string;
  source: string;
};

export type RunInfo = {
  id: string;
  /** Which saved command this run came from, so the phone can offer Re-run. */
  commandId: string;
  /** Short name for the screen, e.g. the saved command's name. */
  title: string;
  /** The command exactly as started, e.g. "npm run build". */
  command: string;
  startedAt: number;
};

export type RunResult = {
  status: RunEnd;
  exitCode: number | null;
  endedAt: number;
  explanation?: Explanation | null;
};

export type RunSnapshot = RunInfo & {
  /** Recent raw output (with ANSI codes) so a phone joining mid-run can catch up. */
  backlog: string;
  progress: number | null;
  end?: RunResult;
};

/** Agent → phone */
export type ServerMessage =
  /** `now` is the laptop clock, so the phone can correct for clock differences. */
  | {
      type: "hello";
      v: number;
      laptop: string;
      now: number;
      run: RunSnapshot | null;
      commands: SavedCommand[];
      push?: { vapidKey: string; subscribed: boolean };
      /** Which tb this is. A laptop can have several tb terminals open at once. */
      terminal?: TerminalInfo;
    }
  | { type: "run-start"; run: RunInfo }
  | { type: "output"; runId: string; data: string }
  | { type: "progress"; runId: string; value: number | null }
  | ({ type: "run-end"; runId: string } & RunResult)
  /** The laptop's saved commands changed (e.g. `tb save` while tb is running). */
  | { type: "commands"; commands: SavedCommand[] }
  | { type: "notice"; text: string };

export type PushSubscriptionJSON = { endpoint: string; keys: { p256dh: string; auth: string } };

/**
 * Phone → agent. The phone can stop a run or start a SAVED command by id.
 * It can never send free-form input to the shell (SCOPE.md: "No free typing, ever").
 */
export type ClientMessage =
  | { type: "stop"; runId: string }
  | { type: "run"; commandId: string }
  | { type: "push-subscribe"; subscription: PushSubscriptionJSON };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;

export function isClientMessage(x: unknown): x is ClientMessage {
  if (!isObj(x)) return false;
  switch (x.type) {
    case "stop":
      return typeof x.runId === "string";
    case "run":
      return typeof x.commandId === "string" && x.commandId.length < 200;
    case "push-subscribe": {
      const s = x.subscription;
      return (
        isObj(s) &&
        typeof s.endpoint === "string" &&
        s.endpoint.startsWith("https://") &&
        s.endpoint.length < 2000 &&
        isObj(s.keys) &&
        typeof s.keys.p256dh === "string" &&
        typeof s.keys.auth === "string"
      );
    }
    default:
      return false;
  }
}
