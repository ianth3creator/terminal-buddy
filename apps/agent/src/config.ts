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

type RawConfig = { commands?: Record<string, string | { run: string; name?: string }> } & Record<string, unknown>;

function readRaw(file: string): RawConfig {
  if (!fs.existsSync(file)) return { commands: {} };
  return JSON.parse(fs.readFileSync(file, "utf8")) as RawConfig;
}

/** Turn "Android Build!" into "android-build" so it's easy to type and safe as an id. */
export function toId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** `tb save <name> "<command>"`: add or replace a saved command in this folder's config. */
export function saveCommand(cwd: string, name: string, run: string): string {
  const id = toId(name);
  if (!id) return 'Give the command a name made of letters or numbers, e.g. tb save build "npm run build"';
  if (!run.trim()) return `What should "${id}" run? e.g. tb save ${id} "npm run build"`;
  const file = path.join(cwd, CONFIG_FILE);
  let raw: RawConfig;
  try {
    raw = readRaw(file);
  } catch (err) {
    return `${CONFIG_FILE} is not valid JSON, so I didn't change it: ${(err as Error).message}`;
  }
  raw.commands ??= {};
  const existed = id in raw.commands;
  raw.commands[id] = name.trim() === id ? run.trim() : { name: name.trim(), run: run.trim() };
  fs.writeFileSync(file, JSON.stringify(raw, null, 2) + "\n");
  return `${existed ? "Updated" : "Saved"} "${id}": ${run.trim()}\nYour phone can start it from the menu while tb is running in this folder.`;
}

/** `tb remove <name>` */
export function removeCommand(cwd: string, name: string): string {
  const file = path.join(cwd, CONFIG_FILE);
  const id = toId(name);
  let raw: RawConfig;
  try {
    raw = readRaw(file);
  } catch (err) {
    return `${CONFIG_FILE} is not valid JSON: ${(err as Error).message}`;
  }
  if (!raw.commands || !(id in raw.commands)) return `There's no saved command called "${id}". See them with: tb list`;
  delete raw.commands[id];
  fs.writeFileSync(file, JSON.stringify(raw, null, 2) + "\n");
  return `Removed "${id}".`;
}

/** Calls back whenever this folder's saved commands change. */
export function watchCommands(cwd: string, onChange: (commands: SavedCommand[]) => void) {
  let last = JSON.stringify(loadCommands(cwd).commands);
  // Polling works the same on every OS and survives editors that replace the file.
  setInterval(() => {
    const { commands, error } = loadCommands(cwd);
    if (error) return;
    const next = JSON.stringify(commands);
    if (next !== last) {
      last = next;
      onChange(commands);
    }
  }, 1000).unref();
}
