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
