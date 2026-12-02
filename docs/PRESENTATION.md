# Terminal Buddy: developer presentation notes

Everything needed to present Terminal Buddy and answer questions about it: the idea, the decisions, how every part works, how it was built, what went wrong and how it was fixed, how to run and release it, and what's left.

- **Repo:** https://github.com/ianth3creator/terminal-buddy
- **npm:** `terminal-buddy-cli` (CLI, command `tb`) and `terminal-buddy-widget` (desktop widget)
- **Hosted relay + phone app:** https://terminal-buddy.terminal-buddy-relay.workers.dev
- **Licence:** MIT · **Author:** Ian Nnamani

---

## 1. The pitch (30 seconds)

> Long builds (`eas build`, Gradle, test suites, AI coding agents) chain you to your laptop. Terminal Buddy lets you walk away. Your phone shows the run live, buzzes when it passes or fails, explains the error in plain English, and lets you re-run it, from anywhere. It's end-to-end encrypted, and the phone can only start commands you saved on the laptop. It can never type into your terminal.

**One command:** `npx terminal-buddy-cli run "npm run build"`, then scan the QR code.

**Who it's for:** students and developers who leave the desk while something long runs; React Native / Expo developers waiting on EAS and Gradle; people running AI coding agents.

---

## 2. Live demo script (the three moments)

Prepare beforehand: phone already paired, notifications on, `terminal-buddy.config.json` with the demo commands (the repo has one), laptop on any network, phone on mobile data.

1. **Live build.** On the laptop: `tb run "node apps/agent/scripts/fake-build.mjs --seconds 40"`. Show the phone: the orb breathing, the pixel timer on the orb, the progress ring filling from the Gradle-style bar, the latest output.
2. **Error ping.** Phone in your pocket. From the phone's ☰ menu, start **"Android build that fails (demo)"**. The phone buzzes; open it: red orb settles with a bounce, **"What went wrong: the same library is included twice"**, with the fix `npx expo install --fix`.
3. **Re-run from anywhere.** Tap **Re-run** on the phone. The laptop terminal prints "Your phone started: …" and the build runs again.

Bonus moments: `tb widget` (glass window floating over your editor); `tb save tests "npm test"` while the phone is open, and the menu updates by itself; the style board at `/#/board` in dev.

---

## 3. From idea to decisions

The project started as a scope document (`SCOPE.md`) and grew through a decisions log (`docs/decisions.md`). The decisions people usually ask about:

| Decision | Why |
|---|---|
| **Phone app is a PWA (web app), not a native app** | Ships to every phone instantly with no app store, one codebase with the desktop widget, and Web Push gives real notifications. A native Expo app comes later, only for home-screen widgets. |
| **The phone can only start saved commands** | The single most important security rule. If a phone could type into the shell, a lost phone or a leaked link would mean remote code execution on your laptop. Saved commands are defined on the laptop only. |
| **End-to-end encryption through a relay** | Phones are rarely on the same network as the laptop (class, mobile data). A relay solves reachability; E2E means the relay can't read anything, so hosting it is low-risk. |
| **Key exchange through the QR code fragment** | The secret sits after `#` in the link. Browsers never send the fragment to servers, so the relay never sees it. No accounts, no key server. |
| **Cloudflare Workers + Durable Objects for the relay** | Free tier, global, WebSockets with hibernation (idle rooms cost nothing), and it can also host the phone app. Self-hosting is supported by deploying the same worker. |
| **Laptop sends push notifications itself** | The laptop already knows when a run ends. Sending Web Push from the laptop keeps the relay dumb (no stored subscriptions, no server logic). |
| **Error explainer: built-in rules first, AI optional later** | Works offline, instantly, privately and for free. AI (the user's own Gemini key) is on the roadmap as an opt-in. |
| **Look: light pastel, soft 3D, frosted glass** | A deliberate brand choice so it films well and stands out from dark "hacker" terminal tools. The 3D is used only where it earns it (the status orb). |
| **Desktop widget in Electron, not Tauri** | Tauri needed 3–5 GB of C++/Rust tooling downloaded over a phone hotspot. Electron reused the same web UI with a ~150 MB setup. It ships as a separate npm package so the CLI stays small. |
| **npm name `terminal-buddy-cli`** | `terminal-buddy` was taken by an unrelated 2022 package. The command inside is still `tb`. |

---

## 4. Architecture

```
┌──────────── laptop ─────────────┐        ┌──── Cloudflare (free tier) ────┐        ┌──── phone ────┐
│ tb (Node CLI)                   │        │ Worker: serves the phone app   │        │ PWA (React)   │
│  ├─ node-pty → your command     │  wss   │ Durable Object "room" per      │  wss   │  unseals in   │
│  ├─ session hub                 │◄──────►│ pairing: forwards ciphertext   │◄──────►│  the browser  │
│  ├─ seal/open (AES-256-GCM)     │        │ between laptop and phones      │        │ Service worker│
│  ├─ local server :4280 (Wi-Fi,  │        └────────────────────────────────┘        │  for push     │
│  │   --tunnel, desktop widget)  │                                                  └───────▲───────┘
│  └─ Web Push (VAPID) ───────────┼──────────────► FCM / Apple push ─────────────────────────┘
│ desktop widget (Electron) ──────┘ reads ~/.terminal-buddy/session.json, connects to 127.0.0.1
└─────────────────────────────────┘
```

### Monorepo layout (pnpm workspaces, TypeScript everywhere)

| Path | What it is |
|---|---|
| `apps/agent` | The CLI (`tb`). node-pty runner, session hub, local server, relay client, push, config, packaging script. |
| `apps/web` | Phone app (`index.html`) and desktop widget page (`widget.html`). Vite + React 19 + Tailwind 4 + React Three Fiber. |
| `apps/relay` | Cloudflare Worker + Durable Object. Also serves the built phone app. |
| `apps/desktop` | Electron shell for the widget. |
| `packages/protocol` | Message types, ANSI line parser, progress reader, encryption. Shared by laptop and phone. |
| `packages/explain` | The error-explainer rules (17) and their tests. |
| `packages/ui` | Design system: tokens, glass panels, buttons, status pill, dial, 3D orb, pixel timer. |

---

## 5. How each part works

### 5.1 Running the command (`apps/agent/src/runner.ts`)
- Uses **node-pty** (the `@lydell/node-pty` build ships prebuilt binaries, so Windows users need no C++ tools) to run the command in a real pseudo-terminal. Colours, progress bars and interactive prompts (e.g. `eas build` questions) behave exactly like a normal terminal.
- The command runs through the platform shell (`cmd.exe /d /s /c` on Windows, `$SHELL -c` elsewhere) so `npm` scripts, `&&` and pipes work as typed.
- Output is mirrored to the laptop terminal, kept in a 200 KB backlog (so a phone joining mid-run catches up) and parsed into lines.
- **Stop** sends Ctrl+C first so tools can clean up, then force-kills after 3 seconds.

### 5.2 Reading terminal output (`packages/protocol/src/terminal.ts`)
- `LineBuffer` strips ANSI escape codes, tracks colours to tag lines as error / warning / success / dim, and handles `\r` progress-bar redraws.
- `readProgress` only trusts real progress patterns (Gradle `45% EXECUTING`, bars like `[####  ] 45%`, "Bundling 45%", "Step 3/5"), so a line like "coverage 85%" isn't mistaken for progress.
- **Windows quirk found in testing:** ConPTY drops the `\r` between progress redraws, so updates arrive glued together ("progress 25%progress 50%"). The reader takes the **last** percentage on a line.

### 5.3 The session hub (`apps/agent/src/session.ts`)
One object owns the saved commands and the current run, computes the explanation when a run fails, and broadcasts every message. The transports (local server, relay) only carry messages in and out, so all rules live in one place:
- `run` messages are accepted only for **saved command ids**; anything else gets "That command isn't in this laptop's saved commands."
- One run at a time.
- `stop` only applies to the current run's id.

### 5.4 Saved commands (`apps/agent/src/config.ts`)
- Stored per project in `terminal-buddy.config.json`. Created with `tb save <name> "<command>"`, `tb init` (from `package.json` scripts) or by editing.
- The command typed with `tb run "…"` counts as saved for that session (the laptop user chose it), so Re-run works on it.
- The file is watched while `tb` runs; changes are pushed to phones live.
- **Commands can only be added on the laptop.** This is deliberate (see §6).

### 5.5 Pairing and end-to-end encryption (`packages/protocol/src/crypto.ts`)
- On first run the laptop creates a **32-byte random secret** and shows `https://<relay>/#k=<secret>` as a QR code.
- Both sides derive, with **HKDF-SHA-256**: an **AES-256-GCM key** for messages, and a **room id** (a 128-bit hash), so the relay routes by a value that reveals nothing about the key.
- Each message: a fresh random 12-byte IV, AES-GCM, and the **direction** ("to-phone" / "to-laptop") bound in as associated data, so a message can't be bounced back at its sender.
- Phone→laptop messages also carry a **timestamp and random nonce**; the laptop drops anything older than 2 minutes or seen before (**replay protection**). The phone stamps messages in laptop time (clock skew is measured at connection).
- The phone removes the secret from the address bar after reading it, and stores it in browser storage. The laptop stores it in `~/.terminal-buddy/state.json`.
- Built on the **Web Crypto API**, so the exact same code runs in Node and in the browser.

### 5.6 The relay (`apps/relay/src/index.ts`)
- A Cloudflare Worker routes `wss://…/r/<roomId>?role=laptop|phone` to a **Durable Object** named after the room id.
- The room forwards sealed frames laptop → all phones and phone → laptop. It never decrypts, stores or logs them. Plain JSON frames are reserved for its own small control messages ("laptop online/offline", "phone joined").
- Uses **WebSocket hibernation**, so idle rooms cost nothing. Limits: 8 phones per room, 1 MB frames.
- The same Worker serves the phone app as static assets (with SPA fallback), so there's one fixed URL.

### 5.7 Push notifications (`apps/agent/src/push.ts`, `apps/web/public/sw.js`)
- The laptop generates **VAPID keys** once. The phone subscribes with the Push API (from the ☰ menu) and sends its subscription over the encrypted channel.
- When a run ends, the laptop sends Web Push through the browser's push service (Google FCM on Android). Payloads are encrypted per the Web Push standard. Dead subscriptions are cleaned up automatically.
- The service worker shows the notification and focuses the app when tapped.
- **iPhone:** push works only when the web app is added to the Home Screen (an Apple rule).

### 5.8 The error explainer (`packages/explain`)
17 rules over the last 250 lines of a failed run: Gradle duplicate class, Android SDK missing, wrong Java version, npm ERESOLVE, missing npm script, no package.json, missing module / unresolved import, TypeScript errors (with count, file and line), out of memory (Node or Gradle), port in use, command not found, permission denied, disk full / watchers, EAS not logged in, network failures, missing Python module, failing tests. Each returns a title, a plain-English reason, a fix and often a fix command. Tested by `packages/explain/src/index.test.ts`. (A real bug found by the tests: the network rule's `ENOTFOUND` matched inside "Module**NotFound**Error" because it was case-insensitive.)

### 5.9 The phone app (`apps/web`)
- **Glance-first layout ("Glance dial")**, chosen from three layout options during design: a large 3D status orb inside a progress ring, three stat chips, the latest output, and an action bar pinned to the bottom.
- **3D orb:** React Three Fiber, a physically based "soft clay" material, studio lighting built from shapes (nothing fetched from a CDN). It breathes while running and settles with one spring bounce when a run ends. Rendered at 2–3× resolution for smooth edges. A CSS orb shows while 3D loads and where WebGL isn't available. Reduced-motion settings are respected.
- **Pixel timer on the orb:** elapsed time drawn as 5×7 dot-matrix digits on a canvas texture, wrapped onto the sphere by a custom shader (curves at the edges, subtle glitch while running, a burst when the run ends).
- **Accessibility:** state is always icon + word + colour, never colour alone; 44–52 px touch targets; contrast checked; reduced motion supported.
- **Feedback rules learned from a real-phone test:** every tap answers immediately ("Starting…", "Tap again to stop", "Reconnecting…"), the menu always opens, and anything that can't happen says why.

### 5.10 Desktop widget (`apps/desktop`, `apps/web/src/widget`)
- `tb` writes `~/.terminal-buddy/session.json` (port, token, process id) while it runs. The Electron app polls it, checks that the process is alive, and connects to `127.0.0.1`.
- Frameless, always on top, remembers its position. On Windows 11 22H2+ it uses the system **acrylic** material (real desktop blur).
- Locked down: sandboxed renderer, context isolation, no Node in the page, no navigation, no new windows, and the page is served through a custom `tb://` protocol restricted to the widget folder.

### 5.11 Several terminals at once
- Every `tb` is its own **terminal** with a random id and a name (the project folder or `--title`). All of a laptop's terminals share one pairing and one relay room; the relay tags each laptop socket with its terminal id, so terminals no longer replace each other.
- Through the relay, every sealed frame is an envelope `{ t: terminalId, m: message }`. Phones send `{ t, m, ts, n }`; each `tb` ignores frames for other terminals.
- **Phone:** with two or more terminals, a strip of small cards (status colour, name, time, progress) sits above the run. The user's pick sticks, and cards keep a fixed order, so the screen never jumps when another terminal starts or finishes. The ☰ menu shows the selected terminal's saved commands.
- **Widget:** each `tb` writes `~/.terminal-buddy/sessions/<pid>.json`; the widget connects to all of them locally, shows the selected one big and the rest as compact rows, and grows upward to fit.
- Backward compatible: phones understand bare messages from CLI 0.1.1, and the relay accepts laptops that send no terminal id.

### 5.12 Other ways to connect
- `--local`: Wi-Fi link to the laptop's own server, protected by a random token.
- `--tunnel`: a temporary Cloudflare quick tunnel (`cloudflared`, no account) when the phone can't reach the laptop directly.

---

## 6. Security model (expect questions here)

| Threat | What stops it |
|---|---|
| Someone runs arbitrary commands on my laptop from a phone | The protocol has no "type text" message at all. Phones send command **ids**; the laptop only runs ids from its own saved list. Adding commands is laptop-only. |
| The relay operator reads my build output | End-to-end AES-256-GCM. The key is only in the QR fragment, which browsers never send to servers. The relay sees room ids and ciphertext. |
| Someone replays an old "run" message | Timestamp + nonce, 2-minute window, duplicates dropped. Tested. |
| A message forged with the wrong key, or plain text | Fails AES-GCM authentication and is dropped silently. Tested. |
| Someone guesses a room | Room ids are 128-bit hashes of a 256-bit secret. Even with the room, they can't read or forge messages. |
| Someone on the same Wi-Fi watches a `--local` link | Needs the random 144-bit token from the link. Wrong token → 401. (Documented: local/tunnel links aren't E2E encrypted.) |
| The desktop widget page is attacked | Sandboxed, no Node access, no navigation, custom protocol limited to its own files. |

**Honest limits to say out loud:** the phone app is loaded from the relay's website, so you trust that site to serve the real code (true of any web app; self-hosting removes that). Push notification text passes through Google/Apple push services (encrypted per the Web Push standard). Local and tunnel links aren't E2E encrypted. Losing a paired phone means someone could see runs and start saved commands, so `tb pair --reset` revokes all phones.

---

## 7. Tools and stack

| Area | Tools |
|---|---|
| Language | TypeScript everywhere, Node.js 20+ |
| Monorepo | pnpm workspaces |
| CLI | node-pty (`@lydell/node-pty` prebuilt), `ws`, `qrcode`, `web-push`, bundled with esbuild into one 48 KB file |
| Phone app | Vite 6, React 19, Tailwind CSS 4, React Three Fiber 9 + Drei 10 (three.js), Web Crypto, Service Worker, Web Push, PWA manifest |
| Fonts | Geist (UI), JetBrains Mono (terminal), self-hosted |
| Relay | Cloudflare Workers, Durable Objects (SQLite-backed, WebSocket hibernation), Wrangler 4 |
| Desktop widget | Electron 39 |
| Tunnel fallback | cloudflared quick tunnels |
| Testing | Playwright (real-browser checks at 360/390/1440 px, real taps), Node test scripts for crypto and the explainer, end-to-end runs against a local `wrangler dev` relay and the deployed relay |
| AI workflow | Built with Claude Code as a pair programmer, using design skills (Impeccable, Emil Kowalski's animation skills, Taste) and the Playwright MCP to look at the real UI after every change |

---

## 8. How it was built (timeline)

| Phase | What happened | Notable problems and fixes |
|---|---|---|
| **0. Setup and design** | Scope, decisions log, product brief, design system, style board, status orb. Layout picked from three options. | Orb edges looked rough: fixed by supersampling (2–3× render), a pale reflection backdrop (the glossy rim was reflecting black) and a higher-resolution environment map. Added the pixel timer shader on request. |
| **1. Wi-Fi MVP** | node-pty runner, local server + token, QR code, phone on live data, two-tap Stop. | Windows ConPTY drops `\r` between progress redraws (reader takes the last %). Phone on its own hotspot couldn't reach the laptop (Android hotspot limitation): added `--tunnel`. Closing a terminal left `tb` running and holding the port: now handles SIGHUP and moves to the next free port. |
| **2. Anywhere + alerts** | Cloudflare relay, E2E crypto, pair once, Web Push, service worker, installable PWA icons. | Push library rejects `http://` contact URLs (local testing), so it falls back to the project URL. A new `workers.dev` address takes about a minute for its TLS certificate. |
| **3. Saved commands + explainer** | Config file, Re-run, saved-commands sheet, 17 explainer rules with tests, security tests. | Explainer test caught a case-insensitive regex matching inside "ModuleNotFoundError". |
| **Launch prep** | npm packaging (esbuild bundle + phone app inside), README, licence, screenshots, GitHub repo, relay deploy, npm publish. | npm requires 2FA to publish; with a security key (Windows Hello) npm opens a browser to approve. npm login sessions expire after a short time. GitHub device login timed out on the hotspot and needed a retry. |
| **Real-phone feedback** | Buttons felt dead. | Re-run took about a second to visibly react; the menu did nothing while reconnecting; demo-mode buttons were inert. Fixed with instant "Starting…", an always-open menu that explains, and "Reconnecting…" labels. |
| **4. Desktop widget** | Electron widget with Windows 11 acrylic, `tb widget`. | Switched from Tauri to Electron to avoid multi-GB installs on a hotspot. `tb widget` failed in folders with spaces (spawned through a shell); now launches Electron directly. |
| **Save from the CLI** | `tb save / list / remove`, live menu updates, save tip after runs. | |
| **Several terminals** | Terminal cards on the phone, compact rows on the widget, terminal ids in the relay. | With two `tb` open, they kept replacing each other in the relay, so the phone flipped between them. Fixed by giving each `tb` its own id and keeping cards in a fixed order. |

---

## 9. What was tested

- Encryption: round-trip, wrong key, tampering, direction binding, fresh IVs, room ids.
- Security: unsaved command refused; replayed (5-minute-old) message ignored; wrong key and plain text ignored.
- End to end on the **deployed relay** over the internet: pair, live output, failure + explanation.
- Local Wi-Fi, `--tunnel` and relay paths; Stop and Re-run with real taps; joining after a run finished; reconnecting.
- npm package installed from a tarball into an empty folder on Windows: 0 vulnerabilities, runs correctly.
- Desktop widget on a real Windows 11 desktop (running, failed, Re-run).
- `tb save` while a phone is connected: the menu updates live.
- **Not yet verified on a real phone:** the push notification buzz (needs the owner's phone).

---

## 10. Running, developing and releasing

```bash
# Develop
pnpm install
pnpm dev                                   # phone app with demo data, http://localhost:5173 (style board: /#/board)
pnpm tb run "npm run build"                # the CLI from source
pnpm --filter @terminal-buddy/desktop start   # the widget from source
pnpm -r typecheck

# Tests
pnpm --filter @terminal-buddy/agent exec tsx ../../packages/explain/src/index.test.ts
pnpm --filter @terminal-buddy/agent exec tsx ../../packages/protocol/src/crypto.test.ts

# Relay (Cloudflare)
npx wrangler login
pnpm --filter @terminal-buddy/relay deploy   # builds the phone app, then deploys

# Release the CLI to npm (bump TB_VERSION each release)
pnpm --filter @terminal-buddy/web build
TB_VERSION=0.1.1 pnpm --filter @terminal-buddy/agent run bundle
cd apps/agent/pkg && npm publish --access public   # approve in the browser with your security key

# Release the widget
TB_VERSION=0.1.1 pnpm --filter @terminal-buddy/desktop run bundle
cd apps/desktop/pkg && npm publish --access public
```

The relay URL baked into the CLI is in `apps/agent/src/relay.ts` (`DEFAULT_RELAY`); anyone can override it with `TB_RELAY`.

---

## 11. What's left

### Phases from the scope
- **Phase 5: phone home-screen widgets.** An Expo app with an Android home-screen widget (status, time, progress) and later an iOS widget + Live Activity on the lock screen. Needs an Expo account (EAS cloud builds); iOS needs an Apple Developer account ($99/year).
- **Phase 6: AI agent connectors.** "Claude Code finished / needs your input" alerts via Claude Code hooks, then GitHub Copilot and Cursor. The agent already has everything except the hook glue.
- **Phase 7 (launch), remaining:** a 10-second demo GIF in the README, the Fits and Fixes "I built it" episode, Product Hunt, Show HN, r/reactnative and r/webdev.

### Smaller features
- Optional AI explanations with the user's own free Gemini key (built-in rules stay first).
- Run history (last 20 runs with logs).
- Several laptops paired to one phone (today a phone stores one pairing).
- Windows 11 Widgets Board card.
- Ideas from users: https://github.com/ianth3creator/terminal-buddy/issues/1

### Known limitations and tech debt
- `tb` must be open on the laptop; there's no background service yet.
- One run at a time per `tb` (open another `tb` for parallel runs; the phone shows them all).
- The laptop's computer name is shown on the phone.
- Push not yet verified on a real phone.
- No CI pipeline yet; tests are run by hand.
- The 3D chunk is ~260 KB gzipped (lazy-loaded after the first screen).
- Hosted relay runs on a free Cloudflare plan; heavy use could hit daily limits (check current Workers / Durable Objects free-tier limits).

---

## 12. Likely questions and answers

**Can someone take over my laptop with this?**
No. The phone can't send text to the shell; there's no such message in the protocol. It can only start commands you saved on the laptop, by id, and stop the current run. Unknown ids are refused.

**Can you (or Cloudflare) read my build output?**
No. It's end-to-end encrypted with AES-256-GCM. The key is in the QR code's `#` fragment, which never reaches any server. The relay only forwards ciphertext.

**Why not just use SSH or a remote desktop app?**
Those give full control of the machine (exactly what's risky from a phone) and aren't designed for "glance and get pinged". Terminal Buddy is read-mostly, with a tiny allow-list of actions, push alerts and error explanations.

**Why a web app and not a native app?**
Instant install, no app store review, one codebase with the desktop widget, and Web Push for notifications. Native only adds home-screen widgets, which is Phase 5.

**Does it work on iPhone?**
Yes. For notifications, add it to the Home Screen first (Apple's rule for web push).

**What happens if I lose my phone?**
Run `tb pair --reset` on the laptop: it creates a new key, so the old phone can no longer connect, and clears its notification subscription.

**What if the relay goes down?**
Use `--local` (same Wi-Fi) or `--tunnel`. Or deploy your own relay; it's one command on a free Cloudflare account.

**Does it work with any command?**
Yes, anything you can type in a terminal. Progress is shown when the tool reports it; explanations are shown when a rule recognises the failure.

**What does it cost?**
Nothing for users. The hosted relay runs on Cloudflare's free tier, and idle rooms cost nothing because of WebSocket hibernation.

**How do the explanations work? Is it AI?**
Not by default. 17 built-in rules match common failure patterns, instantly and offline. Optional AI explanations with your own Gemini key are planned.

**Why Electron for the widget and not Tauri?**
Practical: Tauri needed several GB of compilers downloaded over a phone hotspot. Electron reused the same UI. It's a separate package so the CLI stays tiny, and moving to Tauri later is possible because the widget is just a web page.

**How did you handle Windows?**
Prebuilt node-pty (no build tools), ConPTY's dropped carriage returns, the platform shell for commands, folders with spaces, closing windows cleanly (SIGHUP), and busy ports. It was developed and tested on Windows 11.

**How was AI used in building it?**
Claude Code acted as a pair programmer and builder. The owner made the product and design decisions (scope, look, layout choice, security rules, Electron vs Tauri). Design skills guided the UI, and Playwright checked the real UI in a browser after changes.

---

## 13. Quick facts

- 7 workspace packages; one 48 KB CLI bundle; phone app main bundle ~77 KB gzipped plus a lazy 3D chunk.
- 17 error-explainer rules, 11 test cases; encryption tests; security probes.
- Crypto: 256-bit pairing secret → HKDF-SHA-256 → AES-256-GCM, 96-bit random IVs, direction as AAD, 2-minute replay window.
- Relay: Cloudflare Worker + Durable Objects, max 8 phones per room, 1 MB frames.
- Ports: local server 4280 (next free if busy).
- Files on the laptop: `~/.terminal-buddy/state.json` (pairing, push keys), `session.json` (current run, for the widget), `widget.json` (widget position); `terminal-buddy.config.json` in each project.
