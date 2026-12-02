import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import type { SavedCommand } from "@terminal-buddy/protocol";
import { CONFIG_FILE, initConfig, loadCommands, removeCommand, saveCommand, toId, watchCommands } from "./config.js";
import { lanAddresses } from "./network.js";
import { startServer } from "./server.js";
import { Session } from "./session.js";
import { CLOUDFLARED_INSTALL, findCloudflared, openQuickTunnel } from "./tunnel.js";
import { startRelay } from "./relay.js";
import { setupPush } from "./push.js";
import { loadState, writeSession } from "./state.js";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const HELP = `Terminal Buddy: watch this terminal from your phone.

Usage
  tb run "<command>"   Run a command and watch it on your phone
  tb run <name>        Run a saved command from ${CONFIG_FILE}
  tb                   Wait for your phone to start a saved command
  tb save <name> "<command>"  Save a command your phone can start (this folder)
  tb list              Show this folder's saved commands
  tb remove <name>     Delete a saved command
  tb init              Create ${CONFIG_FILE} from your package.json scripts
  tb pair              Show the pairing QR code again (--reset for a new pairing)
  tb widget            Open the floating desktop widget for the current run

Options
  --local        Wi-Fi only: don't use the Cloudflare relay
  --tunnel       Wi-Fi link through a temporary Cloudflare tunnel instead of the relay
  --port <n>     Port for the Wi-Fi link (default 4280)
  --cwd <dir>    Folder to run in (default: current folder)
  --title <t>    Name shown on the phone for "tb run" commands
  -h, --help     Show this help

Your phone can only start saved commands. It can never type into this terminal.
`;

type Opts = {
  mode: "run" | "wait" | "init" | "pair" | "widget" | "save" | "list" | "remove" | "help";
  args?: string[];
  command?: string;
  port: number;
  cwd: string;
  title?: string;
  tunnel: boolean;
  local: boolean;
  reset: boolean;
};

function parseArgs(argv: string[]): Opts {
  const opts: Opts = {
    mode: "wait",
    port: 4280,
    tunnel: false,
    local: false,
    reset: false,
    // Package-manager scripts run from the package folder; INIT_CWD is where the user typed.
    cwd: process.env.INIT_CWD || process.cwd(),
  };
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "-h" || a === "--help") opts.mode = "help";
    else if (a === "--port") opts.port = Number(argv[++i]);
    else if (a === "--cwd") opts.cwd = path.resolve(argv[++i] ?? ".");
    else if (a === "--title") opts.title = argv[++i];
    else if (a === "--tunnel") opts.tunnel = true;
    else if (a === "--local") opts.local = true;
    else if (a === "--reset") opts.reset = true;
    else rest.push(a);
  }
  if (opts.mode === "help") return opts;
  if (rest[0] === "init") opts.mode = "init";
  else if (rest[0] === "pair") opts.mode = "pair";
  else if (rest[0] === "widget") opts.mode = "widget";
  else if (rest[0] === "save" || rest[0] === "add") {
    opts.mode = "save";
    opts.args = rest.slice(1);
  } else if (rest[0] === "list" || rest[0] === "ls") opts.mode = "list";
  else if (rest[0] === "remove" || rest[0] === "rm") {
    opts.mode = "remove";
    opts.args = rest.slice(1);
  }
  else if (rest[0] === "run") {
    if (rest.length < 2) opts.mode = "help";
    else {
      opts.mode = "run";
      opts.command = rest.slice(1).join(" ");
    }
  } else if (rest[0] === "start" || rest.length === 0) opts.mode = "wait";
  else opts.mode = "help";
  return opts;
}

function findWebRoot(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const candidate of [path.resolve(here, "../web"), path.resolve(here, "../../web/dist")]) {
    if (fs.existsSync(path.join(candidate, "index.html"))) return candidate;
  }
  return null;
}

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const qr = (text: string) => QRCode.toString(text, { type: "terminal", small: true, errorCorrectionLevel: "L" });

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.mode === "help") {
    process.stdout.write(HELP);
    return;
  }
  if (opts.mode === "init") {
    console.log(initConfig(opts.cwd));
    return;
  }
  if (opts.mode === "widget") {
    openWidget();
    return;
  }
  if (opts.mode === "save") {
    const [name, ...cmd] = opts.args ?? [];
    console.log(name ? saveCommand(opts.cwd, name, cmd.join(" ")) : 'Usage: tb save <name> "<command>"   e.g. tb save build "npm run build"');
    return;
  }
  if (opts.mode === "remove") {
    console.log(opts.args?.[0] ? removeCommand(opts.cwd, opts.args[0]) : "Usage: tb remove <name>");
    return;
  }
  if (opts.mode === "list") {
    const { commands, error } = loadCommands(opts.cwd);
    if (error) console.log(error);
    else if (!commands.length) console.log('No saved commands in this folder yet. Add one with:\n  tb save build "npm run build"');
    else for (const c of commands) console.log(`${bold(c.id.padEnd(16))} ${c.run}${c.name !== c.id ? dim(`  (${c.name})`) : ""}`);
    return;
  }

  const state = loadState();
  if (opts.mode === "pair") {
    const { pairLink } = await import("./relay.js");
    const link = pairLink(state, { reset: opts.reset });
    console.log(await qr(link));
    console.log(`Scan with your phone to pair it with this laptop:\n  ${bold(link)}`);
    console.log(dim("Keep this link private: it contains the key that unlocks your runs."));
    return;
  }

  // Saved commands: the config file, plus the command typed with `tb run` (the laptop chose it).
  const loaded = loadCommands(opts.cwd);
  if (loaded.error) console.error(loaded.error);
  const commands: SavedCommand[] = [...loaded.commands];
  let firstCommandId: string | null = null;
  if (opts.mode === "run") {
    const saved = commands.find((c) => c.id === opts.command);
    if (saved) firstCommandId = saved.id;
    else {
      const typed: SavedCommand = { id: "typed", name: opts.title ?? path.basename(opts.cwd), run: opts.command! };
      commands.unshift(typed);
      firstCommandId = typed.id;
    }
  } else if (commands.length === 0) {
    console.log(`No saved commands yet. Create ${CONFIG_FILE} with:\n  tb init\nor run something straight away:\n  tb run "npm run build"`);
    process.exit(1);
  }

  // Several tb can be open at once (one per project or terminal); each is its own "terminal".
  const terminal = {
    id: randomBytes(6).toString("base64url"),
    name: opts.title ?? path.basename(opts.cwd),
  };
  const session = new Session(
    os.hostname(),
    opts.cwd,
    commands,
    () => ({ cols: process.stdout.columns || 100, rows: process.stdout.rows || 30 }),
    terminal,
  );
  // `tb save` in another terminal (or editing the file) updates the phone's menu live.
  watchCommands(opts.cwd, (next) => {
    session.setCommands(next);
    console.log(dim(`\n[Terminal Buddy] Saved commands updated: ${next.map((c) => c.id).join(", ") || "none"}`));
  });

  // Push notifications: the laptop sends them itself when a run ends.
  setupPush(session, state);

  // Wi-Fi link (always), optionally through a quick tunnel.
  const token = randomBytes(18).toString("base64url");
  const webRoot = findWebRoot();
  const firstPort = opts.port;
  for (;;) {
    try {
      await startServer({ port: opts.port, token, webRoot, session });
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "EADDRINUSE" && opts.port < firstPort + 10) {
        opts.port += 1;
        continue;
      }
      console.error(code === "EADDRINUSE" ? `Ports ${firstPort}-${opts.port} are busy. Close other tb windows, or pick one with --port.` : err);
      process.exit(1);
    }
  }

  writeSession({ port: opts.port, token, id: terminal.id, name: terminal.name });
  console.log("");
  console.log(bold("Terminal Buddy") + dim(firstCommandId ? ` · ${commands.find((c) => c.id === firstCommandId)!.run}` : " · waiting for your phone"));
  if (opts.port !== firstPort) console.log(dim(`Port ${firstPort} was busy (another tb still open?), using ${opts.port}.`));

  const wifi = lanAddresses().map((a) => `http://${a}:${opts.port}/?t=${token}`);
  let mainLink: string | null = null;
  let mainNote = "";

  if (opts.tunnel) {
    const bin = findCloudflared();
    if (!bin) {
      console.error(`--tunnel needs cloudflared. Install it with:\n  ${CLOUDFLARED_INSTALL}\nthen open a new terminal and try again.`);
      process.exit(1);
    }
    console.log(dim("Opening a Cloudflare tunnel (a few seconds)…"));
    try {
      const { url, child } = await openQuickTunnel(bin, opts.port);
      mainLink = `${url}/?t=${token}`;
      mainNote = "Works on any network while tb is open. Anyone with this link can watch.";
      process.on("exit", () => child.kill());
    } catch (err) {
      console.error(`Could not open the tunnel: ${(err as Error).message}`);
    }
  } else if (!opts.local) {
    // Default: the end-to-end encrypted relay. Pair once; the phone finds every later run.
    const relay = await startRelay(session, state);
    if (relay.ok) {
      if (relay.firstTime) {
        mainLink = relay.pairLink;
        mainNote = "First time: scan to pair this phone. After that, just open Terminal Buddy on the phone.";
      } else {
        console.log(`${bold("Paired phones")} will see this run at ${bold(relay.appUrl)}` + dim("  (tb pair to add a phone)"));
      }
    } else {
      console.log(dim(`Relay not available (${relay.reason}). Using the Wi-Fi link.`));
    }
  }

  if (!mainLink && wifi[0] && (opts.local || opts.tunnel || !state.pairing)) {
    mainLink = wifi[0];
    mainNote = "Same Wi-Fi only. Anyone with this link on your network can watch.";
  }
  if (mainLink) {
    console.log(await qr(mainLink));
    console.log(`Scan with your phone, or open:\n  ${bold(mainLink)}\n${dim(mainNote)}`);
  }
  if (wifi.length && mainLink !== wifi[0]) console.log(dim(`Same Wi-Fi link: ${wifi[0]}`));
  if (!webRoot) console.log(dim("The phone app is missing from this install."));
  console.log(dim(firstCommandId ? "Press Ctrl+C to stop.\n" : `Saved commands: ${commands.map((c) => c.id).join(", ")}. Press Ctrl+C to quit.\n`));

  // Mirror whichever run is going in this terminal, and keep it interactive (e.g. eas prompts).
  session.on("run-start", (runner) => {
    if (!firstCommandId || runner.info.commandId !== firstCommandId || session.runner !== runner) {
      console.log(dim(`\n[Terminal Buddy] Your phone started: ${runner.info.command}\n`));
    }
    runner.on("output", (d) => process.stdout.write(d));
  });
  session.on("run-end", (_runner, result) => {
    const label = result.status === "passed" ? "\x1b[32mPassed\x1b[0m" : result.status === "stopped" ? "Stopped" : "\x1b[31mFailed\x1b[0m";
    // A stopped process reports an OS-specific code (e.g. -1073741510 on Windows); it means nothing to people.
    const code = result.exitCode !== null && result.status !== "stopped" ? dim(` (exit ${result.exitCode})`) : "";
    console.log(`\n${bold("Terminal Buddy")} · ${label}${code}`);
    if (result.explanation) console.log(`${bold(result.explanation.title)}\n${result.explanation.fix}${result.explanation.fixCommand ? `\n  ${result.explanation.fixCommand}` : ""}`);
    console.log(dim("Your phone shows the result and can re-run it. Press Ctrl+C to quit."));
    const typed = session.runner?.info.commandId === "typed" ? session.runner.info.command : null;
    if (typed && !loadCommands(opts.cwd).commands.some((c) => c.run === typed)) {
      const word = typed.replace(/^(npx|npm run|pnpm( run)?|yarn|bun( run)?)\s+/, "").split(/\s+/)[0] ?? "";
      const suggestion = toId(word) || "build";
      console.log(dim(`Tip: let your phone start this any time:  tb save ${suggestion} "${typed.replace(/"/g, '\\"')}"`));
    }
  });
  process.stdout.on("resize", () => session.runner?.resize(process.stdout.columns, process.stdout.rows));

  if (firstCommandId) session.start(firstCommandId);

  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", (d) => {
      // Ctrl+C with no run going quits; during a run it goes to the command.
      if (!session.busy && d.toString() === "\x03") process.exit(0);
      session.runner?.write(d.toString());
    });
  } else {
    process.on("SIGINT", () => (session.busy ? session.runner?.stop() : process.exit(0)));
  }

  // Closing the terminal window sends SIGHUP (on Windows too): stop the command and quit,
  // instead of leaving tb running invisibly and holding the port.
  process.on("SIGHUP", () => {
    const busy = session.busy;
    if (busy) session.runner?.stop();
    setTimeout(() => process.exit(0), busy ? 1500 : 0);
  });
}

/**
 * The widget is a separate package (it bundles Electron, ~90 MB), fetched on first use.
 * From the repo, the local apps/desktop is used instead.
 */
function openWidget() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const local = path.resolve(here, "../../desktop");
  const fromRepo = fs.existsSync(path.join(local, "src/main.cjs")) && fs.existsSync(path.join(local, "node_modules/electron"));
  const isWin = process.platform === "win32";
  let child;
  if (fromRepo) {
    // Start Electron's binary directly: no shell, so folders with spaces in their names work.
    const electronBin = createRequire(path.join(local, "package.json"))("electron") as unknown as string;
    child = spawn(electronBin, [local], { detached: true, stdio: "ignore" });
  } else {
    // npx is a .cmd on Windows, which needs a shell; these arguments contain no spaces.
    child = spawn(isWin ? "npx.cmd" : "npx", ["-y", "terminal-buddy-widget@latest"], { detached: true, stdio: "ignore", shell: isWin });
  }
  child.unref();
  console.log(fromRepo ? "Opening the widget…" : "Opening the widget (the first time downloads it, about 90 MB)…");
  console.log(dim("It shows whatever tb is running on this laptop. Start a run with: tb run \"npm run build\""));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
