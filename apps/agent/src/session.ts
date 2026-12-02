import { EventEmitter } from "node:events";
import { explain } from "@terminal-buddy/explain";
import {
  PROTOCOL_VERSION,
  type ClientMessage,
  type PushSubscriptionJSON,
  type RunResult,
  type SavedCommand,
  type ServerMessage,
  type TerminalInfo,
} from "@terminal-buddy/protocol";
import { Runner } from "./runner.js";

type SessionEvents = {
  /** Every message for phones, whichever way they're connected. */
  message: [msg: ServerMessage];
  /** A run started (from the laptop or the phone): the CLI mirrors it locally. */
  "run-start": [runner: Runner];
  "run-end": [runner: Runner, result: RunResult];
  "push-subscribe": [sub: PushSubscriptionJSON];
};

/**
 * One tb session: the saved commands, the current run, and everything phones need to see.
 * Transports (Wi-Fi server, Cloudflare relay) only carry messages in and out of here.
 */
export class Session extends EventEmitter<SessionEvents> {
  runner: Runner | null = null;
  private result: RunResult | undefined;
  private pending = "";
  private flushTimer: NodeJS.Timeout | null = null;
  pushInfo: { vapidKey: string; subscribed: boolean } | undefined;

  constructor(
    readonly laptop: string,
    readonly cwd: string,
    public commands: SavedCommand[],
    private readonly size: () => { cols: number; rows: number },
    /** This tb among the laptop's open terminals. */
    readonly terminal: TerminalInfo,
  ) {
    super();
  }

  hello(): ServerMessage {
    return {
      type: "hello",
      v: PROTOCOL_VERSION,
      laptop: this.laptop,
      now: Date.now(),
      run: this.runner ? this.runner.snapshot(this.result) : null,
      commands: this.commands,
      push: this.pushInfo,
      terminal: this.terminal,
    };
  }

  /** Replace the saved commands (keeping the one typed with `tb run`) and tell the phones. */
  setCommands(fromConfig: SavedCommand[]) {
    const typed = this.commands.filter((c) => c.id === "typed");
    this.commands = [...typed, ...fromConfig.filter((c) => c.id !== "typed")];
    this.emit("message", { type: "commands", commands: this.commands });
  }

  get busy() {
    return this.runner?.running ?? false;
  }

  /** Start a saved command. Returns an error message for the phone if it can't. */
  start(commandId: string): string | null {
    const saved = this.commands.find((c) => c.id === commandId);
    if (!saved) return "That command isn't in this laptop's saved commands.";
    if (this.busy) return "A run is already going. Stop it first.";

    const runner = new Runner(saved, this.cwd);
    this.runner = runner;
    this.result = undefined;
    this.pending = "";

    runner.on("output", (data) => {
      this.pending += data;
      this.flushTimer ??= setTimeout(() => this.flush(runner.info.id), 80);
    });
    runner.on("progress", (value) => this.emit("message", { type: "progress", runId: runner.info.id, value }));
    runner.on("end", (status, exitCode, endedAt) => {
      this.flush(runner.info.id);
      const explanation = status === "failed" ? explain(runner.lines.snapshot().map((l) => l.text)) : null;
      const result: RunResult = { status, exitCode, endedAt, explanation };
      if (this.runner === runner) this.result = result;
      this.emit("message", { type: "run-end", runId: runner.info.id, ...result });
      this.emit("run-end", runner, result);
    });

    const { cols, rows } = this.size();
    runner.start(cols, rows);
    this.emit("message", { type: "run-start", run: runner.info });
    this.emit("run-start", runner);
    return null;
  }

  private flush(runId: string) {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    if (!this.pending) return;
    this.emit("message", { type: "output", runId, data: this.pending });
    this.pending = "";
  }

  /** Handle a validated message from a phone. Returns a direct reply, if any. */
  handle(msg: ClientMessage): ServerMessage | null {
    switch (msg.type) {
      case "stop":
        if (this.runner && msg.runId === this.runner.info.id) this.runner.stop();
        return null;
      case "run": {
        const err = this.start(msg.commandId);
        return err ? { type: "notice", text: err } : null;
      }
      case "push-subscribe":
        this.emit("push-subscribe", msg.subscription);
        return null;
    }
  }
}
