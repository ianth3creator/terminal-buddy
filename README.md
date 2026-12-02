# Terminal Buddy

**Watch your laptop's terminal from your phone.** Start a long build, walk away, and your phone shows it live, buzzes when it passes or fails, explains the error in plain English, and lets you re-run it from wherever you are.

```bash
npx terminal-buddy-cli run "npm run build"
```

Scan the QR code once. That's it.

<p align="center">
  <img src="docs/screenshots/running.png" width="260" alt="A build running: a soft 3D orb shows the elapsed time inside a progress ring">
  <img src="docs/screenshots/failed.png" width="260" alt="A failed build with a plain-English explanation and the fix command">
  <img src="docs/screenshots/commands.png" width="260" alt="The saved commands sheet with Run buttons">
</p>

## Why

`eas build`, Gradle, test suites and AI coding agents take minutes. Terminal Buddy lets you leave the desk (go to class, make food) and still know the moment something finishes or breaks.

- **Live on your phone:** status, elapsed time, progress (when the tool reports it) and the full log, in colour.
- **Push notifications:** your phone buzzes when a run passes or fails, even with the app closed.
- **Errors explained:** built-in rules turn common npm, TypeScript, Gradle, Java, Expo/EAS, Python and test failures into a plain-English reason and the command that fixes it.
- **Re-run and stop from the phone:** for commands you saved on the laptop, and only those.
- **Works anywhere:** on mobile data or another network, through an end-to-end encrypted relay.
- **No account, no app store:** the phone app is a web app. Add it to your home screen if you like.

## Quick start

You need Node.js 20 or newer on the laptop.

```bash
# 1. Run anything through Terminal Buddy
npx terminal-buddy-cli run "npm run build"

# 2. Scan the QR code with your phone (first time only: this pairs the phone)
# 3. Tap ☰ → "Notify me on this phone" to get a buzz when runs finish
```

Next time, just run the command again. Your paired phone picks it up on its own.

### Saved commands (re-run from your phone)

```bash
npx terminal-buddy-cli init   # creates terminal-buddy.config.json from your package.json scripts
npx terminal-buddy-cli        # waits; start any saved command from your phone
```

```json
{
  "commands": {
    "build": "npm run build",
    "android": { "name": "Android release", "run": "eas build --platform android" }
  }
}
```

Your phone can start **only** these. There is no way to type into your terminal from the phone, by design.

### Desktop widget

```bash
npx terminal-buddy-cli widget   # or: npx terminal-buddy-widget
```

A small glass window that floats above your other windows and shows whatever `tb` is running on this laptop: status, time, progress, the last line, and Stop / Re-run. On Windows 11 it uses real acrylic glass. Drag it anywhere; it remembers where you put it. (It's a separate download, about 90 MB, the first time.)

<p align="center"><img src="docs/screenshots/widget.png" width="380" alt="The desktop widget showing a failed build with Re-run"></p>

Install it globally to get the short `tb` command: `npm i -g terminal-buddy-cli`, then `tb run "npm test"`.

### Options

| | |
|---|---|
| `tb run "<command>"` | Run a command and watch it on your phone |
| `tb run <name>` | Run a saved command |
| `tb` | Wait for your phone to start a saved command |
| `tb init` | Create `terminal-buddy.config.json` |
| `tb pair` / `tb pair --reset` | Show the pairing QR again / pair from scratch |
| `tb widget` | Open the floating desktop widget |
| `--local` | Same Wi-Fi only, don't use the relay |
| `--tunnel` | Wi-Fi link through a temporary Cloudflare tunnel (needs `cloudflared`) |
| `--cwd <dir>`, `--port <n>`, `--title <t>` | Folder, local port, name on the phone |

## Security and privacy

- **End-to-end encrypted.** Pairing puts a 256-bit secret in the QR code, inside the part of the link after `#`, which browsers never send to servers. Everything between laptop and phone is sealed with AES-256-GCM. The relay only routes ciphertext; it never sees your output, commands or keys.
- **Saved commands only.** The phone can start commands listed by the laptop and stop the current run. Nothing else. Unknown commands are refused, and old or replayed messages are dropped.
- **Nothing stored on servers.** The relay keeps no logs or output. Pairing keys live in `~/.terminal-buddy/` on your laptop and in your phone's browser storage.
- **Wi-Fi and `--tunnel` links** use a random token instead of end-to-end encryption, so anyone who has the full link can watch while `tb` is open. Don't share it.
- **Honest limits:** the phone app is loaded from the relay's website, so you trust that site to serve the real app, as with any web app. You can [run your own relay](#self-hosting-the-relay).

Found a security problem? Please open a private security advisory on GitHub instead of a public issue.

## How it works

```
laptop: tb ──(node-pty)── your command
   │  sealed with your pairing key
   ▼
Cloudflare Worker relay (one Durable Object room per pairing, sees ciphertext only)
   ▲
   │  unsealed in the browser
phone: Terminal Buddy web app  ·  push notifications are sent by the laptop
```

Monorepo (pnpm): `apps/agent` (CLI), `apps/web` (phone app + widget page, React + Three.js), `apps/desktop` (Electron widget), `apps/relay` (Cloudflare Worker), `packages/protocol` (messages + encryption), `packages/explain` (error rules), `packages/ui` (design system).

## Self-hosting the relay

```bash
git clone https://github.com/ianth3creator/terminal-buddy && cd terminal-buddy
pnpm install
pnpm --filter @terminal-buddy/relay deploy      # deploys to your own Cloudflare account (free tier)
TB_RELAY=https://terminal-buddy.<you>.workers.dev npx terminal-buddy-cli run "npm test"
```

## Roadmap

- [x] Live output, progress, stop from the phone
- [x] End-to-end encrypted relay, pair once
- [x] Push notifications when a run ends
- [x] Built-in error explanations, saved commands, re-run
- [ ] Optional AI explanations with your own free Gemini key
- [ ] Run history (last 20 runs)
- [x] Desktop floating widget (Electron, Windows 11 acrylic glass)
- [ ] Windows Widgets Board card
- [ ] "Claude Code / Cursor finished or needs you" alerts
- [ ] Android and iOS home-screen widgets, iOS Live Activity

## Contributing

Issues and pull requests are welcome. Good first issues: new error-explainer rules in [`packages/explain`](packages/explain/src/index.ts) (each rule is a regex and a plain-English message, with a test case in `index.test.ts`).

```bash
pnpm install
pnpm tb run "npm run build"          # run the agent from source
pnpm dev                             # phone app with demo data at http://localhost:5173 (style board: /#/board)
pnpm -r typecheck
```

## License

MIT © Ian Nnamani
