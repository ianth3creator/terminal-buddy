/**
 * Turns a raw terminal stream (ANSI colours, cursor moves, \r progress bars) into plain lines
 * with a simple tone, which is all the phone needs to render a readable log.
 */

export type Tone = "plain" | "dim" | "ok" | "warn" | "err";
export type Line = { text: string; tone: Tone };

// CSI (ESC [ ... final), OSC (ESC ] ... BEL/ST) and other two-char escapes.
const ANSI = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g;
const SGR = /\x1b\[([0-9;]*)m/g;

function toneFromSgr(codes: number[], current: Tone): Tone {
  let tone = current;
  for (const c of codes) {
    if (c === 0 || c === 39) tone = "plain";
    else if (c === 31 || c === 91) tone = "err";
    else if (c === 33 || c === 93) tone = "warn";
    else if (c === 32 || c === 92) tone = "ok";
    else if (c === 2 || c === 90 || c === 37) tone = "dim";
  }
  return tone;
}

/** When the tool did not colour a line, guess from its words. */
function toneFromText(text: string): Tone | null {
  if (/\b(error|failed|failure|exception|ERR!)\b/i.test(text)) return "err";
  if (/\b(warn(ing)?|deprecated)\b/i.test(text)) return "warn";
  if (/\b(success(ful)?|passed|done|✓|✔)\b/i.test(text)) return "ok";
  return null;
}

export class LineBuffer {
  readonly lines: Line[] = [];
  private current = "";
  private currentTone: Tone = "plain";
  private sgrTone: Tone = "plain";
  /** True when the current line was rewritten with \r (a progress bar). */
  private overwritten = false;

  constructor(private readonly max = 2000) {}

  /** Feed raw output. Returns true if anything visible changed. */
  push(chunk: string): boolean {
    let changed = false;
    // Split on SGR so colours can be tracked, then strip every other escape.
    let last = 0;
    for (const m of chunk.matchAll(SGR)) {
      changed = this.feedText(chunk.slice(last, m.index)) || changed;
      const codes = (m[1] || "0").split(";").map(Number);
      this.sgrTone = toneFromSgr(codes, this.sgrTone);
      if (this.current.trim() === "") this.currentTone = this.sgrTone;
      last = (m.index ?? 0) + m[0].length;
    }
    changed = this.feedText(chunk.slice(last)) || changed;
    return changed;
  }

  private feedText(raw: string): boolean {
    if (!raw) return false;
    const text = raw.replace(ANSI, "");
    for (const ch of text) {
      if (ch === "\n") this.commit();
      else if (ch === "\r") {
        this.overwritten = true;
        this.pendingReset = true;
      } else {
        if (this.pendingReset) {
          this.current = "";
          this.pendingReset = false;
          this.currentTone = this.sgrTone;
        }
        if (ch >= " " || ch === "\t") this.current += ch;
      }
    }
    return true;
  }
  private pendingReset = false;

  private commit() {
    this.pendingReset = false;
    const text = this.current.replace(/\s+$/, "");
    const tone = this.currentTone !== "plain" ? this.currentTone : toneFromText(text) ?? "plain";
    this.lines.push({ text, tone });
    if (this.lines.length > this.max) this.lines.splice(0, this.lines.length - this.max);
    this.current = "";
    this.currentTone = this.sgrTone;
    this.overwritten = false;
  }

  /** Committed lines plus the line still being written (e.g. a live progress bar). */
  snapshot(): Line[] {
    const live = this.current.replace(/\s+$/, "");
    if (!live || this.pendingReset) return this.lines;
    const tone = this.currentTone !== "plain" ? this.currentTone : toneFromText(live) ?? "plain";
    return [...this.lines, { text: live, tone }];
  }

  /** The line currently being redrawn with \r, if any: where progress bars live. */
  liveLine(): string | null {
    return this.overwritten && this.current ? this.current : null;
  }
}

/**
 * Reads progress only where tools actually report it, to avoid false readings
 * like "coverage 85%". Returns 0..1 or null.
 */
const PROGRESS_PATTERNS = [
  // Gradle: "<==========---> 80% EXECUTING [1m 3s]"
  /(\d{1,3})%\s+(?:EXECUTING|CONFIGURING|INITIALIZING)/g,
  // Bars like "[#####     ] 45%" or "████░░░ 45%"
  /[\]|█▓▒░#=>-]\s*(\d{1,3}(?:\.\d+)?)\s?%/g,
  // "Progress: 45%", "building 45%", "Bundling 45%"
  /\b(?:progress|building|bundling|compiling|uploading|downloading)\b[^\d]{0,12}(\d{1,3}(?:\.\d+)?)\s?%/gi,
];

export function readProgress(line: string): number | null {
  const s = line.replace(ANSI, "");
  // Take the LAST match: on Windows, ConPTY can drop the \r between redraws, so
  // "progress 25%progress 50%" arrives as one line and the newest value is at the end.
  for (const re of PROGRESS_PATTERNS) {
    let last: string | undefined;
    for (const m of s.matchAll(re)) last = m[1];
    if (last !== undefined) {
      const v = Number(last) / 100;
      if (v >= 0 && v <= 1) return v;
    }
  }
  // "Step 3/5", "[3/5]"
  const step = s.match(/\b(?:step\s+)?\[?(\d{1,3})\s*\/\s*(\d{1,3})\]?\s/i);
  if (step && /step|\[/i.test(step[0])) {
    const a = Number(step[1]);
    const b = Number(step[2]);
    if (b > 0 && a <= b) return a / b;
  }
  return null;
}
