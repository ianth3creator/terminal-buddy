#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { Runner } from "./runner.js";
import { startServer } from "./server.js";
import { lanAddresses } from "./network.js";
import { CLOUDFLARED_INSTALL, findCloudflared, openQuickTunnel } from "./tunnel.js";

const HELP = `Terminal Buddy: watch this terminal from your phone.

Usage
  tb run "<command>"     Run a command and stream it to your phone

Options
  --tunnel       Reach this laptop from any network (mobile data, other Wi-Fi) through a
                 temporary Cloudflare https link. Needs cloudflared; no account required.
  --port <n>     Port for the phone link (default 4280)
  --cwd <dir>    Folder to run the command in (default: current folder)
  --title <t>    Name shown on the phone (default: folder name)
  -h, --help     Show this help

Examples
  tb run "npm run build"
  tb run --tunnel "eas build --platform android"
`;

function parseArgs(argv: string[]) {
  const opts: { command?: string; port: number; cwd: string; title?: string; tunnel: boolean } = {
    port: 4280,
    tunnel: false,
    // pnpm/npm scripts run from the package folder; INIT_CWD is where the user typed the command.
    cwd: process.env.INIT_CWD || process.cwd(),
  };
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "-h" || a === "--help") return null;
    else if (a === "--port") opts.port = Number(argv[++i]);
    else if (a === "--cwd") opts.cwd = path.resolve(argv[++i] ?? ".");
    else if (a === "--title") opts.title = argv[++i];
    else if (a === "--tunnel") opts.tunnel = true;
    else rest.push(a);
  }
  if (rest[0] !== "run" || rest.length < 2) return null;
  opts.command = rest.slice(1).join(" ");
  return opts;
}

function findWebRoot(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const candidate of [path.resolve(here, "../../web/dist"), path.resolve(here, "../web")]) {
    if (fs.existsSync(path.join(candidate, "index.html"))) return candidate;
  }
  return null;
}

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts?.command) {
    process.stdout.write(HELP);
    process.exit(opts === null && process.argv.slice(2).some((a) => a === "-h" || a === "--help") ? 0 : 1);
  }

  const token = randomBytes(18).toString("base64url");
  const runner = new Runner(opts.command, opts.cwd, opts.title);
  const webRoot = findWebRoot();
  const laptop = os.hostname();

  // If the port is busy (often an earlier tb still running), quietly try the next few.
  const firstPort = opts.port;
  for (;;) {
    try {
      await startServer({ port: opts.port, token, webRoot, laptop, runner });
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "EADDRINUSE" && opts.port < firstPort + 10) {
        opts.port += 1;
        continue;
      }
      console.error(
        code === "EADDRINUSE"
          ? `Ports ${firstPort}-${opts.port} are all busy. Close other tb windows, or pick one with --port.`
          : err,
      );
      process.exit(1);
    }
  }
  if (opts.port !== firstPort) console.log(dim(`Port ${firstPort} was busy (another tb still open?), using ${opts.port}.`));

  const links = lanAddresses().map((a) => `http://${a}:${opts.port}/?t=${token}`);
  console.log("");
  console.log(bold("Terminal Buddy") + dim(` · ${opts.command}`));

  // Open the tunnel before the run starts, so the QR code isn't buried in build output.
  let tunnelLink: string | null = null;
  if (opts.tunnel) {
    const bin = findCloudflared();
    if (!bin) {
      console.error(`--tunnel needs cloudflared. Install it with:\n  ${CLOUDFLARED_INSTALL}\nthen open a new terminal and try again.`);
      process.exit(1);
    }
    console.log(dim("Opening a secure tunnel through Cloudflare (takes a few seconds)…"));
    try {
      const { url, child } = await openQuickTunnel(bin, opts.port);
      tunnelLink = `${url}/?t=${token}`;
      process.on("exit", () => child.kill());
      child.on("exit", () => console.log(dim("\n[Terminal Buddy] The Cloudflare tunnel closed, so the phone link stopped working.")));
    } catch (err) {
      console.error(`Could not open the tunnel: ${(err as Error).message}`);
      console.error(dim("Falling back to the Wi-Fi link."));
    }
  }

  const primary = tunnelLink ?? links[0];
  if (primary) {
    console.log(await QRCode.toString(primary, { type: "terminal", small: true, errorCorrectionLevel: "L" }));
    console.log(
      tunnelLink
        ? `Scan with your phone (works on any network), or open:\n  ${bold(tunnelLink)}`
        : `Scan with your phone (same Wi-Fi), or open:\n  ${bold(primary)}`,
    );
    for (const l of tunnelLink ? links : links.slice(1)) console.log(dim(`  Same Wi-Fi only: ${l}`));
  } else {
    console.log("No Wi-Fi address found. Connect to Wi-Fi, or add --tunnel to use any network.");
  }
  if (!webRoot) console.log(dim("Phone app not built yet: run `pnpm --filter @terminal-buddy/web build` once."));
  console.log(
    dim(
      tunnelLink
        ? "Anyone with this link can watch this run over the internet while tb is open. Press Ctrl+C to stop.\n"
        : "Anyone with this link can watch this run. Press Ctrl+C to stop.\n",
    ),
  );

  // Mirror the run in this terminal too, and keep it interactive (prompts like `eas build` questions).
  const cols = process.stdout.columns || 100;
  const rows = process.stdout.rows || 30;
  runner.on("output", (d) => process.stdout.write(d));
  runner.start(cols, rows);
  process.stdout.on("resize", () => runner.resize(process.stdout.columns, process.stdout.rows));

  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", (d) => {
      // Ctrl+C after the run ended quits Terminal Buddy; during a run it goes to the command.
      if (!runner.running && d.toString() === "\x03") process.exit(0);
      runner.write(d.toString());
    });
  } else {
    process.on("SIGINT", () => (runner.running ? runner.stop() : process.exit(0)));
  }

  // Closing the terminal window sends SIGHUP (on Windows too): stop the command and quit,
  // instead of leaving tb running invisibly and holding the port.
  process.on("SIGHUP", () => {
    if (runner.running) runner.stop();
    setTimeout(() => process.exit(0), runner.running ? 1500 : 0);
  });

  runner.on("end", (status, exitCode) => {
    const label = status === "passed" ? "\x1b[32mPassed\x1b[0m" : status === "stopped" ? "Stopped" : "\x1b[31mFailed\x1b[0m";
    // A stopped process reports an OS-specific code (e.g. -1073741510 on Windows); it means nothing to people.
    const code = exitCode !== null && status !== "stopped" ? dim(` (exit ${exitCode})`) : "";
    console.log(`\n${bold("Terminal Buddy")} · ${label}${code}`);
    console.log(dim("Your phone still shows the result. Press Ctrl+C to quit."));
  });
}

main();
