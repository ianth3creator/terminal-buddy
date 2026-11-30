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
