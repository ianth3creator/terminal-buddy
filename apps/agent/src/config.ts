import fs from "node:fs";
import path from "node:path";
import type { SavedCommand } from "@terminal-buddy/protocol";

export const CONFIG_FILE = "terminal-buddy.config.json";

/**
 * terminal-buddy.config.json lists the commands the phone may start:
 *   { "commands": { "build": "npm run build", "android": { "name": "Android build", "run": "eas build -p android" } } }
 */
export function loadCommands(cwd: string): { commands: SavedCommand[]; file: string | null; error?: string } {
  const file = path.join(cwd, CONFIG_FILE);
  if (!fs.existsSync(file)) return { commands: [], file: null };
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as { commands?: Record<string, unknown> };
    const out: SavedCommand[] = [];
    for (const [id, v] of Object.entries(raw.commands ?? {})) {
      if (typeof v === "string" && v.trim()) out.push({ id, name: id, run: v.trim() });
      else if (v && typeof v === "object" && typeof (v as { run?: unknown }).run === "string") {
        const o = v as { run: string; name?: unknown };
        out.push({ id, name: typeof o.name === "string" ? o.name : id, run: o.run.trim() });
      }
    }
    return { commands: out, file };
  } catch (err) {
    return { commands: [], file, error: `${CONFIG_FILE} is not valid JSON: ${(err as Error).message}` };
  }
}

const USEFUL_SCRIPTS = /^(build|test|lint|typecheck|check|e2e|android|ios|start|dev|deploy|release)(:|$)/;

/** `tb init`: write a starter config from package.json scripts. Never overwrites. */
export function initConfig(cwd: string): string {
  const file = path.join(cwd, CONFIG_FILE);
  if (fs.existsSync(file)) return `${CONFIG_FILE} already exists. Edit it to change your saved commands.`;
  const commands: Record<string, string> = {};
  const pkgFile = path.join(cwd, "package.json");
  if (fs.existsSync(pkgFile)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8")) as { scripts?: Record<string, string> };
      const pm = fs.existsSync(path.join(cwd, "pnpm-lock.yaml"))
        ? "pnpm"
        : fs.existsSync(path.join(cwd, "yarn.lock"))
          ? "yarn"
          : fs.existsSync(path.join(cwd, "bun.lockb")) || fs.existsSync(path.join(cwd, "bun.lock"))
            ? "bun"
            : "npm run";
      for (const name of Object.keys(pkg.scripts ?? {})) {
        if (USEFUL_SCRIPTS.test(name)) commands[name] = `${pm} ${name}`;
      }
    } catch {
      /* ignore a broken package.json */
    }
  }
  if (Object.keys(commands).length === 0) commands.build = "npm run build";
  fs.writeFileSync(file, JSON.stringify({ commands }, null, 2) + "\n");
  return `Created ${CONFIG_FILE} with: ${Object.keys(commands).join(", ")}.\nYour phone can start only these commands. Edit the file to add or remove some.`;
}
