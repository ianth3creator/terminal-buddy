// Builds the publishable `terminal-buddy-widget` npm package into apps/desktop/pkg.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, "..");
const root = path.resolve(app, "../..");
const out = path.join(app, "pkg");
const version = process.env.TB_VERSION || "0.1.0";
const web = path.join(root, "apps/web/dist");
if (!fs.existsSync(path.join(web, "widget.html"))) {
  console.error("Build the web app first: pnpm --filter @terminal-buddy/web build");
  process.exit(1);
}
const electronVersion = JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8")).devDependencies.electron;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(app, "src"), path.join(out, "src"), { recursive: true });
fs.cpSync(path.join(app, "bin"), path.join(out, "bin"), { recursive: true });
fs.cpSync(web, path.join(out, "web"), { recursive: true });
for (const f of ["LICENSE"]) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.writeFileSync(
  path.join(out, "README.md"),
  "# Terminal Buddy widget\n\nA small always-on-top glass window that shows what `tb` is running on this laptop.\n\n```bash\nnpx terminal-buddy-widget\n# or, with the CLI installed: tb widget\n```\n\nPart of [Terminal Buddy](https://github.com/ianth3creator/terminal-buddy).\n",
);
fs.writeFileSync(
  path.join(out, "package.json"),
  JSON.stringify(
    {
      name: "terminal-buddy-widget",
      version,
      description: "Floating desktop widget for Terminal Buddy: the current terminal run, always on top.",
      license: "MIT",
      author: "Ian Nnamani",
      homepage: "https://github.com/ianth3creator/terminal-buddy#readme",
      repository: { type: "git", url: "git+https://github.com/ianth3creator/terminal-buddy.git" },
      main: "src/main.cjs",
      bin: { "terminal-buddy-widget": "bin/widget.cjs" },
      files: ["src", "bin", "web", "README.md", "LICENSE"],
      engines: { node: ">=20" },
      dependencies: { electron: electronVersion },
    },
    null,
    2,
  ) + "\n",
);
console.log(`Packed terminal-buddy-widget@${version} in apps/desktop/pkg`);
