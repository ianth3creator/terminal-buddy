import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** Finds cloudflared on PATH or in its usual install folders (a fresh install isn't on PATH until a new terminal). */
export function findCloudflared(): string | null {
  const exe = process.platform === "win32" ? "cloudflared.exe" : "cloudflared";
  const candidates = [
    ...(process.env.PATH ?? "").split(path.delimiter).map((d) => path.join(d, exe)),
    "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
    "C:\\Program Files\\cloudflared\\cloudflared.exe",
    "/opt/homebrew/bin/cloudflared",
    "/usr/local/bin/cloudflared",
    "/usr/bin/cloudflared",
  ];
  for (const c of candidates) {
    try {
      if (c && fs.statSync(c).isFile()) return c;
    } catch {
      /* not here */
    }
  }
  // Last resort: maybe the shell knows it by name.
  const probe = spawnSync(exe, ["--version"], { stdio: "ignore" });
  return probe.status === 0 ? exe : null;
}

export const CLOUDFLARED_INSTALL =
  process.platform === "win32"
    ? "winget install --id Cloudflare.cloudflared -e"
    : process.platform === "darwin"
      ? "brew install cloudflared"
      : "see https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/";

/**
 * Opens a temporary Cloudflare "quick tunnel" to the local port and resolves with its public
 * https URL. No Cloudflare account needed. The tunnel closes when this process exits.
 */
export function openQuickTunnel(bin: string, port: number, timeoutMs = 45_000): Promise<{ url: string; child: ChildProcess }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`], {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let log = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Cloudflare tunnel did not start within ${timeoutMs / 1000}s.\n${log.slice(-800)}`));
    }, timeoutMs);
    const onData = (buf: Buffer) => {
      log += buf.toString();
      const m = log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m) {
        clearTimeout(timer);
        child.stdout?.off("data", onData);
        child.stderr?.off("data", onData);
        // Keep draining output so cloudflared never blocks on a full pipe.
        child.stdout?.resume();
        child.stderr?.resume();
        resolve({ url: m[0], child });
      }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`cloudflared exited (code ${code}).\n${log.slice(-800)}`));
    });
  });
}
