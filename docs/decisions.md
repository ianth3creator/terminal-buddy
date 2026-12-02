# Decisions log

Short, dated entries. SCOPE.md §10 holds the original scoping decisions; new ones go here.

## Setup checklist
- [x] Emil Kowalski skills (`.claude/skills/`, copied, locked in `skills-lock.json`)
- [x] Impeccable
- [x] Taste skill (`design-taste-frontend`)
- [x] Playwright MCP (`.mcp.json`, project scope — restart Claude Code to load it)
- [ ] Figma MCP (by hand, see SCOPE.md §7)

## Log
- 22 Nov 2026 — Look: light pastel soft 3D + glass.
- 22 Nov 2026 — Error explainer: built-in rules first, optional free Gemini API key.
- 22 Nov 2026 — Widgets: desktop widgets alongside the web app; phone app + widgets after traction.
- 23 Nov 2026 — npm name `terminal-buddy` is TAKEN (unrelated PowerShell package, v0.0.2, 2022). `termbuddy` also taken. Free: `tbuddy`, `terminal-buddy-cli`. Decide before Phase 7; a scoped name (`@<user>/terminal-buddy`) also works. Internal workspace names use `@terminal-buddy/*` (not published).
- 24 Nov 2026 — Build order: Phase 0 style board first (tokens, glass panel, button, status orb), then Phase 1 stream.
- 24 Nov 2026 — Relay: both. Hosted free relay on Cloudflare Workers + Durable Objects (default for `npx`) and a self-host option (same protocol, plain Node WebSocket server). Needs a free Cloudflare account by Phase 2.
- 24 Nov 2026 — Live-run screen layout: "Glance dial" (big 3D status orb inside a progress ring, stat chips, latest output, bottom action bar). Picked from 3 options on the Impeccable decision page. Plan: apps/web/.impeccable/surfaces/.
- 24 Nov 2026 — Phase 0 stack in place: Vite 6 + React 19 + Tailwind 4 + R3F 9 / Drei 10. Fonts self-hosted (Geist, JetBrains Mono). Orb lighting is built from Drei Lightformers, so nothing loads from a CDN.
- 24 Nov 2026 — Phone may "Stop run" (owner approved). Stop and Re-run are the only remote actions; still no free typing.
- 24 Nov 2026 — Orb shows elapsed time as a pixelated LED readout (5x7 bitmap digits, curved onto the sphere, glitch flicker while running, a burst that calms down at the end; none with reduced motion). The status pill keeps the plain-text time for screen readers and quick reading.
- 27 Nov 2026 — Phase 1 works on Wi-Fi: `pnpm tb run "<command>"` runs the command in node-pty (@lydell/node-pty, prebuilt, no C++ tools on Windows), serves the phone app + a WebSocket on port 4280, and prints a QR code + link with a random session token. Wrong token → 401. Phone can watch, and Stop (two taps). Re-run waits for saved commands (Phase 3).
- 27 Nov 2026 — Windows ConPTY drops the \r between progress-bar redraws, so progress is read from the LAST percentage on a line.
- 27 Nov 2026 — Phase 1 traffic is plain (no TLS/encryption) on the local network; the token in the link is the only protection. Phase 2 adds end-to-end encryption and the relay.
- 27 Nov 2026 — Agent runs from TypeScript via tsx for now; bundle to one JS file before the npm release (Phase 7).
- 27 Nov 2026 — `tb run --tunnel` opens a Cloudflare quick tunnel (cloudflared, no account) and puts the https link in the QR code, so the phone works on any network. Added because an Android phone hosting the hotspot could not reach the laptop. Traffic is https to Cloudflare, but not end-to-end encrypted until Phase 2.
- 30 Nov 2026 — Launch push: Phases 2 + 3 built the same night. npm name `terminal-buddy-cli` (bins: `terminal-buddy-cli`, `tb`), v0.1.0.
- 30 Nov 2026 — Relay = Cloudflare Worker + SQLite-backed Durable Object per pairing room (WebSocket hibernation), also hosts the phone app. Self-host by deploying apps/relay and setting TB_RELAY.
- 30 Nov 2026 — E2E: 32-byte pairing secret in the QR link fragment (#k=), HKDF → AES-256-GCM key + room id. Direction bound as AAD. Phone→laptop messages carry timestamp + nonce; >2 min old or repeated = dropped.
- 30 Nov 2026 — Push: laptop sends Web Push itself (web-push, VAPID keys in ~/.terminal-buddy/state.json); relay not involved.
- 30 Nov 2026 — Saved commands: terminal-buddy.config.json; the command typed with `tb run "<cmd>"` counts as saved for that session (the laptop chose it), so Re-run works. Phone can never send free text.
- 30 Nov 2026 — Error explainer: 17 built-in rules (packages/explain) with tests. Gemini AI explanation moved to the roadmap.
- 30 Nov 2026 — Tested: encrypted relay end to end on wrangler dev (pair, start saved command, failure + explanation, re-run), forged/unsaved/replayed/wrong-key messages rejected, npm tarball installs and runs on Windows with 0 vulnerabilities.
- 2 Dec 2026 — Relay deployed: https://terminal-buddy.terminal-buddy-relay.workers.dev (default TB_RELAY). Tested end to end over the internet.
- 2 Dec 2026 — Button feedback after a real-phone test: Run/Re-run show "Starting…" instantly (8 s timeout → message), menu always opens (explains when offline), disabled buttons say "Reconnecting…", stuck "Stopping…" resets after 8 s, demo-mode buttons work.
- 2 Dec 2026 — Phase 4 desktop widget built with Electron, not Tauri (owner's call: Tauri needed ~3–5 GB of C++/Rust installs over a phone hotspot). Separate npm package `terminal-buddy-widget` (Electron ~90 MB, fetched on first `tb widget`), so the CLI stays small. Can move to Tauri later; the widget UI is a plain web page (apps/web/widget.html).
- 2 Dec 2026 — Widget finds the run through ~/.terminal-buddy/session.json (port + token + pid, removed on exit) and connects to the local agent on 127.0.0.1. Windows 11 22H2+ gets backgroundMaterial "acrylic"; elsewhere a transparent window with a pastel glass card. Sandboxed renderer, no navigation, no new windows.
- 2 Dec 2026 — Saving commands: `tb save <name> "<command>"`, `tb list`, `tb remove`; config watched while tb runs so the phone menu updates live; save tip after typed runs. Commands can only be added on the laptop (never from a phone). CLI 0.1.1.
- 2 Dec 2026 — README rewritten as an install/usage guide; docs/PRESENTATION.md added (idea → decisions → architecture → security → timeline → what's left → Q&A).
- 2 Dec 2026 — Several terminals: each tb is a "terminal" (random id + folder name). Relay tags laptop sockets by terminal id instead of replacing them; sealed frames carry { t, m } envelopes. Phone shows terminal cards (fixed order, sticky selection, menu per terminal); widget shows the selected terminal big and others as rows, reading ~/.terminal-buddy/sessions/. CLI 0.1.2, widget 0.1.1. Backward compatible with CLI 0.1.1.
- 2 Dec 2026 — Running notification: a quiet push 5 s after start, then every 30 s (state, elapsed, progress, last line), replaced by the buzzing pass/fail notification (same tag; final waits for any in-flight update). Web notifications cannot show a per-second live counter. CLI 0.1.3. Phase 5 (Expo widgets) deferred: needs Expo account + cloud builds, not safely doable in the time left.
