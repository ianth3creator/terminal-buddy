import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import path from "node:path";
import pty from "@lydell/node-pty";
import { LineBuffer, readProgress, type RunEnd, type RunInfo, type RunSnapshot, type SavedCommand } from "@terminal-buddy/protocol";

const BACKLOG_CHARS = 200_000;

type RunnerEvents = {
  output: [data: string];
  progress: [value: number | null];
  end: [status: RunEnd, exitCode: number | null, endedAt: number];
};

/** Runs one command in a real terminal (node-pty) and reports output, progress and the result. */
export class Runner extends EventEmitter<RunnerEvents> {
  readonly info: RunInfo;
  private proc: pty.IPty | null = null;
  private backlog = "";
  private progress: number | null = null;
  /** Parsed lines, kept for progress reading and the error explainer. */
  readonly lines = new LineBuffer(400);
  private stopRequested = false;
  private end: RunSnapshot["end"];

  private readonly command: string;

  constructor(saved: SavedCommand, private readonly cwd: string) {
    super();
    this.command = saved.run;
    this.info = {
      id: randomUUID(),
      commandId: saved.id,
      title: saved.name || path.basename(cwd),
      command: saved.run,
      startedAt: Date.now(),
    };
  }

  start(cols: number, rows: number) {
    const isWin = process.platform === "win32";
    // Use the platform shell so npm scripts, pipes and && behave like they do when typed.
    const file = isWin ? process.env.ComSpec || "cmd.exe" : process.env.SHELL || "/bin/sh";
    // On Windows node-pty takes a pre-quoted command line string.
    const args: string[] | string = isWin ? `/d /s /c "${this.command}"` : ["-c", this.command];

    this.proc = pty.spawn(file, args, {
      name: "xterm-256color",
      cols,
      rows,
      cwd: this.cwd,
      env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? "1" } as Record<string, string>,
    });

    this.proc.onData((data) => {
      this.backlog = (this.backlog + data).slice(-BACKLOG_CHARS);
      this.emit("output", data);
      this.lines.push(data);
      const live = this.lines.liveLine();
      const recent = this.lines.lines.slice(-3).map((l) => l.text);
      for (const candidate of [live, ...recent.reverse()]) {
        if (!candidate) continue;
        const p = readProgress(candidate);
        if (p !== null) {
          if (p !== this.progress) {
            this.progress = p;
            this.emit("progress", p);
          }
          break;
        }
      }
    });

    this.proc.onExit(({ exitCode }) => {
      const status: RunEnd = this.stopRequested ? "stopped" : exitCode === 0 ? "passed" : "failed";
      const endedAt = Date.now();
      this.end = { status, exitCode, endedAt };
      this.proc = null;
      this.emit("end", status, exitCode, endedAt);
    });
  }

  write(data: string) {
    this.proc?.write(data);
  }

  resize(cols: number, rows: number) {
    try {
      this.proc?.resize(cols, rows);
    } catch {
      /* the process may already be gone */
    }
  }

  stop() {
    if (!this.proc) return;
    this.stopRequested = true;
    // Ctrl+C first so the tool can clean up, then force it if it ignores us.
    this.proc.write("\x03");
    const p = this.proc;
    setTimeout(() => {
      if (this.proc === p) p.kill();
    }, 3000);
  }

  get running() {
    return this.proc !== null;
  }

  snapshot(end?: RunSnapshot["end"]): RunSnapshot {
    return { ...this.info, backlog: this.backlog, progress: this.progress, end: end ?? this.end };
  }
}
