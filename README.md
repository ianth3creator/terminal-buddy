# Terminal Buddy

**Watch your laptop's terminal from your phone.** Start a long build, walk away, and your phone shows it live, buzzes when it passes or fails, explains the error in plain English, and lets you re-run it from wherever you are.

```bash
npx terminal-buddy-cli run "npm run build"
```

Scan the QR code once. That's it.

<p align="center">
  <img src="docs/screenshots/running.png" width="250" alt="A build running: a soft 3D orb shows the elapsed time inside a progress ring">
  <img src="docs/screenshots/failed.png" width="250" alt="A failed build with a plain-English explanation and the fix command">
  <img src="docs/screenshots/commands.png" width="250" alt="The saved commands menu with Run buttons">
</p>

[![npm](https://img.shields.io/npm/v/terminal-buddy-cli)](https://www.npmjs.com/package/terminal-buddy-cli) ![license](https://img.shields.io/badge/license-MIT-lilac) ![node](https://img.shields.io/badge/node-%E2%89%A520-green)

## What it does

- **Live on your phone:** status, elapsed time, progress (when the tool reports it) and the full coloured log.
- **Push notifications:** your phone buzzes when a run passes or fails, even with the app closed.
- **Errors explained:** common npm, TypeScript, Gradle, Java, Expo/EAS, Python and test failures turned into a plain-English reason plus the command that fixes it.
- **Run saved commands from anywhere:** save `npm run build` once on the laptop, start it from your phone in class.
- **Stop a run from your phone:** two taps, so a stray tap can't kill a 20-minute build.
- **Several terminals at once:** run `tb` in as many terminals or projects as you like. The phone shows them all as small cards; tap one to see it full size. It never jumps between them on its own.
- **Desktop widget:** a small glass window that floats above your other windows.
- **Private by design:** end-to-end encrypted. The phone can only start commands you saved on the laptop. It can never type into your terminal.

No account. No app store: the phone app is a web app you can add to your home screen.

---

## Install

You need **Node.js 20 or newer** on the laptop (Windows, macOS or Linux). Nothing to install on the phone.

**Try it without installing:**
```bash
npx terminal-buddy-cli run "npm run build"
```

**Or install it once to get the short `tb` command** (used in the rest of this guide):
```bash
npm install -g terminal-buddy-cli
tb run "npm run build"
```

> Without the global install, replace `tb` with `npx terminal-buddy-cli` in every command below.

## First run: pair your phone (once)

1. In your project folder, run any command through Terminal Buddy:
   ```bash
   tb run "npm run build"
   ```
2. A **QR code** appears in the terminal. Scan it with your phone's camera and open the link.
3. Your phone shows the run live. It's now **paired**: it remembers this laptop, and future runs show up on their own.
4. Optional, recommended: tap **☰ → Notify me on this phone → Turn on** so it buzzes when runs finish.
5. Optional: in your phone browser's menu choose **Add to Home Screen**, so Terminal Buddy opens like an app. *(On iPhone this is required for notifications.)*

Next time, just run `tb run "…"` and open Terminal Buddy on your phone.

## Save commands your phone can start

Your phone can start **only** commands you saved on the laptop, per project folder.

```bash
tb save build "npm run build"
tb save android "eas build --platform android"
tb save tests "npm test"

tb list              # see this folder's saved commands
tb remove tests      # delete one
tb init              # or: create the list from your package.json scripts
```

Then, in that folder, start Terminal Buddy and leave it running:

```bash
tb
```

On your phone, tap **☰** to see your saved commands and tap **Run**. The command runs on the laptop, and you watch it live. If you save a new command while `tb` is running, it appears on the phone straight away.

> **Tip:** after you run a command with `tb run "…"`, Terminal Buddy prints the exact `tb save …` line to save it.

Saved commands live in `terminal-buddy.config.json` in your project:
```json
{
  "commands": {
    "build": "npm run build",
    "android": { "name": "Android release", "run": "eas build --platform android" }
  }
}
```

## Using the phone app

| On the phone | What it does |
|---|---|
| The orb and ring | Status at a glance: yellow running, green passed, coral failed, lilac stopped. The orb shows the time; the ring shows progress. |
| **Stop run** | Tap twice to stop the current run on the laptop. |
| **Re-run** | Start the same command again (when it's a saved command). |
| **Copy error** | Copy the error lines to paste into a search or an AI chat. |
| **Full log** | Jump to the whole log, in colour. |
| **☰ menu** | The selected terminal's saved commands (tap **Run**), how to add more, and notifications. |
| **Terminals** cards | With two or more `tb` open: one card per terminal (status, time, progress). Tap one to show it big. |
| "What went wrong" | Appears on failure when a built-in rule recognises the error: the reason and the fix. |

## Desktop widget

```bash
tb widget            # or: npx terminal-buddy-widget
```

A small glass window that floats above your other windows and shows whatever `tb` is running on this laptop: status, time, progress, the last line, plus Stop and Re-run. With several `tb` open, the others appear as compact rows underneath; click one to show it big. On Windows 11 it uses real acrylic glass. Drag it anywhere; it remembers where you put it. The first time, it downloads about 90 MB (it's built on Electron).

<p align="center"><img src="docs/screenshots/widget.png" width="380" alt="The desktop widget showing a failed build with Re-run"></p>

## All commands

| Command | What it does |
|---|---|
| `tb run "<command>"` | Run a command and watch it on your phone |
| `tb run <name>` | Run a saved command |
| `tb` | Wait in this folder; start saved commands from your phone |
| `tb save <name> "<command>"` | Save a command your phone can start |
| `tb list` / `tb remove <name>` | See / delete saved commands |
| `tb init` | Create saved commands from `package.json` scripts |
| `tb pair` / `tb pair --reset` | Show the pairing QR again / start a fresh pairing (unpairs old phones) |
| `tb widget` | Open the desktop widget |

| Option | |
|---|---|
| `--local` | Same Wi-Fi only; don't use the relay |
| `--tunnel` | Same-Wi-Fi-style link through a temporary Cloudflare tunnel (needs `cloudflared`) |
| `--cwd <dir>` | Run in another folder |
| `--port <n>` | Local port (default 4280; moves to the next free one) |
| `--title <text>` | Name shown on the phone |

## Troubleshooting

**`tb` is not recognized.** It isn't installed globally yet: run `npm install -g terminal-buddy-cli`, then open a **new** terminal window. Still missing? Check that npm's global folder (`npm config get prefix`) is on your PATH. Or skip installing and use `npx terminal-buddy-cli` instead of `tb`.

**Windows PowerShell says "running scripts is disabled on this system".** Allow scripts you installed yourself, once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. Or run `tb.cmd` instead of `tb`, or use Command Prompt.

**The phone says "laptop offline".** `tb` isn't running on the laptop. Start `tb` (or `tb run "…"`) and the phone reconnects by itself.

**Nothing in the ☰ menu.** No commands are saved in the folder where `tb` is running. Run `tb save build "npm run build"` there.

**I want to pair a new phone.** Run `tb pair` and scan the code. `tb pair --reset` makes a new key and unpairs all old phones.

**No notifications.** Open Terminal Buddy from the paired link (https), tap ☰ → Turn on, and allow notifications. On iPhone, add it to the Home Screen first and open it from there. Notifications come from the laptop, so `tb` must be running.

**On the same Wi-Fi the link won't open.** Some networks (campus, hotels, some phone hotspots) block devices from reaching each other. Use the default paired link (it goes through the relay), or `--tunnel`.

**`tb` says the port is busy.** Another `tb` is still open somewhere. Close it, or ignore it: `tb` moves to the next free port.

## Security and privacy

- **End-to-end encrypted.** Pairing puts a 256-bit secret in the QR code, after the `#` in the link, a part browsers never send to servers. Everything between laptop and phone is sealed with AES-256-GCM. The relay only routes ciphertext; it never sees your output, commands or keys.
- **Saved commands only.** The phone can start commands the laptop saved and stop the current run. Nothing else. Unknown commands are refused, and old or replayed messages are dropped.
- **Nothing stored on servers.** The relay keeps no logs or output. Keys live in `~/.terminal-buddy/` on your laptop and in your phone's browser storage.
- **`--local` and `--tunnel` links** use a random token instead of end-to-end encryption, so anyone with the full link can watch while `tb` is open. Don't share them.
- **Honest limits:** the phone app is loaded from the relay's website, so you trust that site to serve the real app, as with any web app. You can [run your own relay](#self-hosting-the-relay).

Found a security problem? Please open a private security advisory on GitHub instead of a public issue.

## How it works

```
laptop: tb ──(node-pty)── your command
   │  sealed with your pairing key (AES-256-GCM)
   ▼
Cloudflare Worker relay: one Durable Object room per pairing, sees ciphertext only
   ▲
   │  unsealed in the browser
phone: Terminal Buddy web app      push notifications are sent by the laptop (Web Push)
```

Monorepo (pnpm): `apps/agent` (CLI), `apps/web` (phone app + widget page, React + Three.js), `apps/desktop` (Electron widget), `apps/relay` (Cloudflare Worker), `packages/protocol` (messages + encryption), `packages/explain` (error rules), `packages/ui` (design system). The full story is in [docs/PRESENTATION.md](docs/PRESENTATION.md).

## Self-hosting the relay

```bash
git clone https://github.com/ianth3creator/terminal-buddy && cd terminal-buddy
pnpm install
pnpm --filter @terminal-buddy/relay deploy      # deploys to your own Cloudflare account (free tier)
TB_RELAY=https://terminal-buddy.<you>.workers.dev tb run "npm test"
```

## Roadmap

- [x] Live output, progress, stop from the phone
- [x] End-to-end encrypted relay, pair once
- [x] Push notifications when a run ends
- [x] Built-in error explanations, saved commands, re-run
- [x] Desktop floating widget
- [ ] Optional AI explanations with your own free Gemini key
- [ ] Run history (last 20 runs)
- [ ] "Claude Code / Cursor finished or needs you" alerts
- [ ] Android and iOS home-screen widgets, iOS Live Activity
- [ ] Your idea? [Vote or suggest here](https://github.com/ianth3creator/terminal-buddy/issues/1)

## Contributing

Issues and pull requests are welcome. Good first issues: new error-explainer rules in [`packages/explain`](packages/explain/src/index.ts) (each rule is a regex and a plain-English message, with a test case in `index.test.ts`).

```bash
pnpm install
pnpm tb run "npm run build"          # run the CLI from source
pnpm dev                             # phone app with demo data at http://localhost:5173 (style board: /#/board)
pnpm -r typecheck
```

## License

MIT © Ian Nnamani
