// Builds the publishable npm package `terminal-buddy-cli` into apps/agent/pkg:
//   pkg/dist/cli.js   the agent, bundled with our workspace packages
//   pkg/web/          the phone app (served on Wi-Fi / tunnel links)
//   pkg/package.json  only the runtime dependencies that can't be bundled
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const agent = path.resolve(here, "..");
const root = path.resolve(agent, "../..");
const out = path.join(agent, "pkg");
const agentPkg = JSON.parse(fs.readFileSync(path.join(agent, "package.json"), "utf8"));
const version = process.env.TB_VERSION || "0.1.2";

// Native or CommonJS-heavy deps stay as real dependencies.
const external = ["@lydell/node-pty", "ws", "qrcode", "web-push"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "dist"), { recursive: true });

await build({
  entryPoints: [path.join(agent, "src/cli.ts")],
  outfile: path.join(out, "dist/cli.js"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  external,
  banner: { js: "#!/usr/bin/env node\nimport { createRequire as __tbRequire } from 'node:module'; const require = __tbRequire(import.meta.url);" },
  legalComments: "none",
  logLevel: "warning",
});
// The source file's own shebang is dropped by esbuild; the banner adds it back on line 1.

const webDist = path.join(root, "apps/web/dist");
if (!fs.existsSync(path.join(webDist, "index.html"))) {
  console.error("Build the phone app first: pnpm --filter @terminal-buddy/web build");
  process.exit(1);
}
fs.cpSync(webDist, path.join(out, "web"), { recursive: true });

const deps = Object.fromEntries(external.map((d) => [d, agentPkg.dependencies[d]]));
const pkg = {
  name: "terminal-buddy-cli",
  version,
  description: "Watch your laptop's terminal from your phone. Live output, push alerts when a build fails, plain-English errors, and re-run saved commands. End-to-end encrypted.",
  keywords: ["terminal", "cli", "build", "phone", "notifications", "expo", "eas", "gradle", "pwa", "remote"],
  license: "MIT",
  author: "Ian Nnamani",
  homepage: "https://github.com/ianth3creator/terminal-buddy#readme",
  repository: { type: "git", url: "git+https://github.com/ianth3creator/terminal-buddy.git" },
  bugs: { url: "https://github.com/ianth3creator/terminal-buddy/issues" },
  type: "module",
  bin: { "terminal-buddy-cli": "dist/cli.js", tb: "dist/cli.js" },
  files: ["dist", "web", "README.md", "LICENSE"],
  engines: { node: ">=20" },
  dependencies: deps,
};
fs.writeFileSync(path.join(out, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
for (const f of ["README.md", "LICENSE"]) {
  if (fs.existsSync(path.join(root, f))) fs.copyFileSync(path.join(root, f), path.join(out, f));
}
const size = (p) => fs.statSync(p).size;
console.log(`Packed terminal-buddy-cli@${version} in apps/agent/pkg (cli.js ${(size(path.join(out, "dist/cli.js")) / 1024).toFixed(0)} KB)`);
