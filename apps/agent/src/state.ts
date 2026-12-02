import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { PushSubscriptionJSON } from "@terminal-buddy/protocol";

/**
 * What this laptop remembers between runs, in ~/.terminal-buddy/state.json:
 * the pairing secret (shared with paired phones), push keys and phone subscriptions.
 * Never uploaded anywhere.
 */
export type State = {
  pairing?: { relay: string; secret: string; createdAt: number };
  vapid?: { publicKey: string; privateKey: string };
  subscriptions: PushSubscriptionJSON[];
};

const DIR = process.env.TB_HOME || path.join(os.homedir(), ".terminal-buddy");
const FILE = path.join(DIR, "state.json");

export function loadState(): State {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<State>;
    return { subscriptions: [], ...raw };
  } catch {
    return { subscriptions: [] };
  }
}

export function saveState(state: State) {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  // Owner-only on macOS/Linux; on Windows the user profile folder is already private.
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
}

export const STATE_FILE = FILE;

/**
 * The running tb session, for the desktop widget on this laptop: which local port to
 * connect to and the token for it. Removed when tb exits. Never leaves the laptop.
 */
const SESSION_FILE = path.join(DIR, "session.json");

export function writeSession(info: { port: number; token: string }) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(SESSION_FILE, JSON.stringify({ ...info, pid: process.pid, startedAt: Date.now() }), { mode: 0o600 });
  const cleanup = () => {
    try {
      const cur = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8")) as { pid?: number };
      // Another tb may have started since; only remove our own entry.
      if (cur.pid === process.pid) fs.unlinkSync(SESSION_FILE);
    } catch {
      /* already gone */
    }
  };
  process.on("exit", cleanup);
}

export const SESSION_PATH = SESSION_FILE;
