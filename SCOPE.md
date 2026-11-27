# Terminal Buddy — Project Scope

> Watch your laptop's terminal from your phone. Leave for class while the build runs.

Owner: Ian Nnamani · Started: 22 Nov 2026 · Status: scoping
Repo (planned): `github.com/<your-username>/terminal-buddy` · Licence: MIT (planned)

---

## 1. Purpose

Long builds (`npm`, `npx`, `eas build`, Android bundles, test suites) tie you to your laptop.
Terminal Buddy lets you walk away and still:

- see the build live on your phone,
- get pinged the moment it finishes or fails, with the error in plain English,
- re-run (or stop) a command you saved — and only commands you saved, so nobody can type into your laptop from a phone.

It is also a **portfolio project**: open source, installable from GitHub in one command, polished enough to collect stars and to demo on camera (Fits and Fixes "I built it" episode).

## 2. Who it's for

- Students and devs who leave the desk while something long runs.
- React Native / Expo devs waiting on EAS and Gradle builds.
- Anyone running AI coding agents (Claude Code, Copilot, Cursor) who wants to know when the agent is done or stuck (later phase).

## 3. How it is shipped

| Surface | What it is | How users get it |
|---|---|---|
| Laptop agent | Small Node.js program that runs/attaches to commands and streams output | `npx terminal-buddy` (npm) or clone from GitHub |
| Phone app | Installable web app (PWA) | Open the site, "Add to Home Screen" |
| Desktop widget | Small always-on-top 3D glass window on Windows (later macOS/Linux) | Ships with the laptop agent |
| Mobile widgets | Home-screen widget + live build progress | Needs a native app (Expo) — only after the web app ships and gets traction |

**Widgets reality check:**
- **Windows:** two routes. (a) Our own floating glass mini-window (Tauri) — full freedom over the 3D glass look. (b) The Windows 11 Widgets Board: PWAs can define widgets there, but they must be Adaptive Card templates, not our HTML, so the 3D glass style can't be used there. Plan: (a) first, (b) as a bonus.
- **Phone:** a web app can't put a widget on the home screen. Home-screen widgets need a native app. Expo's `expo-widgets` builds home-screen widgets and iOS Live Activities from React components. **Decision (22 Nov):** desktop widgets are built alongside the web app (same web tech); the phone app + phone widgets wait until the web app ships and gets traction.

## 4. Features

### v1 (must have)
1. **Run & stream** — `tb run "npm run build"` runs the command in a real terminal (node-pty) and streams output live.
2. **Live view on phone** — scrolling terminal view, status pill (running / passed / failed), elapsed time, progress when the tool reports it.
3. **Pairing** — scan a QR code shown on the laptop to pair the phone. No accounts in v1.
4. **Secure link** — end-to-end encrypted. Works when the phone is on a different network (in class), not only on home Wi-Fi.
5. **Notifications** — push when a run finishes or fails (Web Push; on iPhone the PWA must be added to the home screen first).
6. **Error explainer** — on failure, show the last error in plain English. **Decision:** built-in rules for common errors (EAS, Gradle, npm, TypeScript) first; optional AI explanation through a free Google Gemini API key (from Google AI Studio) that the user pastes in. Check Gemini's current free-tier limits before launch.
7. **Saved commands** — commands listed in `terminal-buddy.config.json` on the laptop. The phone can only trigger those. No free typing, ever.

### v1.1 (should have, built alongside the web app)
- Desktop floating widget (Tauri) showing the current run.
- Windows 11 Widgets Board widget (Adaptive Cards, from the PWA manifest).
- Run history (last 20 runs) with logs.
- Multiple laptops paired to one phone.

### Later (after traction)
- Expo app: Android + iOS home-screen widgets, iOS Live Activity for build progress.
- Agent connectors: Claude Code (hooks), GitHub Copilot, Cursor — "agent finished / needs input" alerts.
- Telegram / WhatsApp notifications.
- Teams: share a run link with a teammate.

### Never (by design)
- Free-form typing into the laptop shell from the phone.
- Storing terminal output on our servers.

## 5. Architecture (proposed)

```
terminal-buddy/                 (monorepo, pnpm workspaces)
├─ apps/
│  ├─ agent/        Node.js + TypeScript CLI: node-pty, WebSocket client, QR pairing, config
│  ├─ web/          PWA: Vite + React + TypeScript + Tailwind, R3F for 3D glass, Web Push
│  ├─ relay/        Tiny WebSocket relay (Cloudflare Workers + Durable Objects, free tier) — passes encrypted bytes only
│  ├─ desktop/      Tauri mini-window widget (Phase 4)
│  └─ mobile/       Expo app for home-screen widgets / Live Activities (Phase 5)
├─ packages/
│  ├─ protocol/     Shared message types + encryption helpers
│  ├─ ui/           Design system: glass panels, 3D components, tokens
│  └─ explain/      Error-explainer rules
└─ docs/            Docs site + demo GIFs for the README
```

Flow: laptop agent ⇄ relay ⇄ phone PWA. The relay never sees plain text (keys are exchanged through the QR code).

## 6. Design direction — light pastel soft 3D + glass (decided 22 Nov)

**Style:** light, airy, pastel. Soft 3D objects (rounded, clay-like shapes, soft studio lighting, gentle shadows) and frosted glass panels (white, translucent, bright edges). The terminal itself sits in a deeper glass panel so log text stays readable.

**Palette (starting point):**
| Role | Colour |
|---|---|
| Background | Soft gradient: lavender `#EEE8FF` → peach `#FFEDE4` → mint `#E6F8F1` |
| Glass panel | `rgba(255,255,255,0.55)` fill, `rgba(255,255,255,0.85)` 1px border, 24px blur, soft shadow `0 20px 60px rgba(120,100,180,0.18)` |
| Terminal panel | Deep plum glass `rgba(42,37,64,0.88)` with light text `#F3F1FA` |
| Running | Warm yellow `#F5B83D` (nod to the Fits and Fixes yellow) |
| Passed | Soft green `#34C38F` |
| Failed | Soft coral `#F2647A` |
| Soft 3D accents | Lilac `#B8A6FF`, sky `#9ED8FF`, peach `#FFC2A8` |
| Text | Ink `#1E1B2E`, muted `#6B6880` |

**Type:** Inter or Geist for UI, JetBrains Mono for terminal output.

**3D stack:**
- React Three Fiber + Drei — `MeshTransmissionMaterial` for real refractive glass objects (hero, status orb); soft clay-like materials for the pastel 3D shapes.
- Spline — design soft 3D shapes visually, export to the web.
- CSS `backdrop-filter` for everyday glass panels (cheap, fast on phones).
- Performance rule: 3D only where it earns it (hero, status orb, widget). The terminal view stays light.

## 7. References and tools (from the videos you sent)

### Component libraries and backgrounds
| Name | What it gives us | Link | Notes |
|---|---|---|---|
| Particles (by Casberry) | Animated particle backgrounds, copy/customize | Search "Particles Casberry" — exact URL not confirmed yet | Video 1 |
| OriginKit | ~50 free animated components (text, backgrounds, buttons, galleries); React/Next/Vite/Framer; has an MCP | https://originkit.dev | Free API key needed for code via MCP |
| daisyUI | Tailwind component classes + themes | https://daisyui.com | MIT |
| Uilora | 700+ animated components for web **and React Native**, includes 3D/WebGL pieces; has MCP | Search "Uilora" (Product Hunt: Premium UI Components for Next.js and React Native) | Check licence/pricing before using in an MIT repo |
| Forge UI | Animated React components (Tailwind + Framer Motion) | https://forgeui.in | Open source |
| Uiverse | 7,000+ community UI elements (buttons, loaders, toggles) | https://uiverse.io | Good for glass buttons/loaders |
| React Three Fiber + Drei | 3D in React, glass material | https://docs.pmnd.rs/react-three-fiber | Core of the soft 3D look |
| Spline | Visual 3D design tool | https://spline.design | For soft 3D shapes |

### Claude Code design skills (Video 2)
| Skill | What it does | Install |
|---|---|---|
| Emil Kowalski's skills | Animation and UI-polish judgement (`emil-design-eng`, `animate`, `review-animations`…) | `npx skills add emilkowalski/skills` |
| Impeccable | Design vocabulary + commands (`/impeccable shape`, `/polish`, `/audit`), flags "AI slop" patterns | `npx skills add pbakaus/impeccable` |
| Taste Skill | Art direction distilled from 247 curated sites, checks its own output in a browser | `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"` |

### MCP servers (Video 2)
| MCP | Why | Install |
|---|---|---|
| Playwright | Lets Claude open the app in a real browser and test it | `claude mcp add playwright -s project -- npx -y @playwright/mcp@latest` (saved in the project's `.mcp.json`) |
| Figma | Lets Claude read Figma designs and turn them into code | Follow Figma's official MCP server guide (help.figma.com) |
| OriginKit | Browse/fetch OriginKit components from Claude | See originkit.dev |

### Workflow (Video 3)
- **Project memory:** keep a `docs/` (or Obsidian vault) with decisions, so Claude Code re-reads context each session. Start with `CLAUDE.md` in the repo root.
- **Save tokens:** keep `CLAUDE.md` short, point to docs instead of pasting them.
- **Notifications:** Telegram alerts are a nice future connector for Terminal Buddy itself.

> Setup: Claude Code installs the skills and Playwright itself (see CLAUDE.md, "First session setup"). Only Figma needs installing by hand: the Figma desktop app, then Figma's official MCP server guide (help.figma.com).

## 8. Phases

| Phase | Goal | Done when |
|---|---|---|
| 0. Setup & design | Repo, monorepo, design tokens, glass + soft 3D components, logo | Style board approved; `packages/ui` has panel, button, status orb |
| 1. MVP on home Wi-Fi | Agent runs a command and streams to the PWA on the same network | Phone shows a live `npm run build` |
| 2. Anywhere + alerts | Relay, QR pairing, encryption, Web Push | Build fails while you're out → phone buzzes |
| 3. Saved commands + explainer | Config file, re-run button, error rules (+ optional AI) | Tap "re-run" from class, it runs on the laptop |
| 4. Desktop widget | Tauri glass mini-window; optional Windows Widgets Board card | Floating widget shows current run |
| 5. Mobile widgets | Expo app with home-screen widget + iOS Live Activity | Build progress on the lock screen |
| 6. Agent connectors | Claude Code hooks first, then Copilot/Cursor | "Claude is done / needs you" alerts |
| 7. Launch | README with demo GIFs, docs site, npm publish, Product Hunt, Fits and Fixes episode | v1.0.0 tag |

**For the "I built it" episode:** Phases 1–3 are enough to film the three moments (live build, error ping, re-run tap).

## 9. GitHub star plan
- README that sells in 5 seconds: one-line pitch, 10-second demo GIF, one-command install.
- `npx terminal-buddy` works on first try on Windows, macOS, Linux.
- Good first issues labelled; CONTRIBUTING.md; MIT licence.
- Launch: TikTok/IG episode → Product Hunt → Hacker News "Show HN" → r/reactnative, r/webdev.

## 10. Decisions log
- 22 Nov — Look: light pastel soft 3D + glass.
- 22 Nov — Error explainer: built-in rules first, optional free Gemini API key.
- 22 Nov — Widgets: desktop widgets alongside the web app; phone app + phone widgets after the web app ships and gets traction.

## 11. Still open
1. ~~Relay~~ — decided 24 Nov: both (see docs/decisions.md). Create a free Cloudflare account before Phase 2.
2. Name check: is `terminal-buddy` free on npm and GitHub? (check in Phase 0)
