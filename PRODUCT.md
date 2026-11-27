# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
pnpm monorepo, TypeScript throughout (decided in SCOPE.md §5).
- Phone app: PWA with Vite + React + Tailwind; React Three Fiber + Drei for the few 3D moments; CSS `backdrop-filter` for glass panels.
- Laptop agent: Node.js CLI using node-pty.
- Relay: Cloudflare Workers + Durable Objects (hosted default) plus a self-hostable Node relay.
- Later: Tauri desktop widget, Expo app for phone widgets.

## Users
Primary: a student or developer who started a long command (npm/npx builds, `eas build`, Gradle, test suites) and walked away from the laptop: in class, on a bus, in another room. They glance at their phone for seconds at a time to answer "is it still going, did it pass, what broke?" and, when needed, re-run a saved command.
Secondary: the same person at the laptop, starting a run and pairing the phone by QR code.
Later: people waiting on AI coding agents (Claude Code, Copilot, Cursor) to finish or ask for input.

## Product Purpose
Free people from sitting next to a long-running terminal. Success: you leave for class mid-build, your phone buzzes when it fails, you read the error in plain English, and you tap re-run from your seat.

## Positioning
- The phone can only trigger commands saved in the laptop's config file. There is no remote typing into the shell, by design.
- End-to-end encrypted. The relay only passes ciphertext, and terminal output is never stored on our servers.
- Failures come with a plain-English explanation (built-in rules first, optional AI explanation with the user's free Gemini key).
- One command to start (`npx …`), and it works away from home Wi-Fi.

## Operating Context
- Phone use is glance-length, often one-handed, in bright or public places, sometimes on a weak connection.
- The phone app is a PWA. On iPhone it must be added to the home screen to get push notifications.
- Pairing happens once, at the laptop, by scanning a QR code. There are no accounts in v1.
- Typical commands: `npm run build`, `npx expo …`, `eas build`, `./gradlew assembleRelease`, `npm test`. Output can be thousands of lines with ANSI colours and progress bars.

## Capabilities and Constraints
- v1: run and stream a command, live phone view (status running/passed/failed, elapsed time, progress when reported), QR pairing, encrypted relay, push on finish/fail, error explainer, saved commands.
- v1.1: Tauri desktop floating widget, Windows Widgets Board card, run history (last 20), multiple laptops.
- Never: free-form remote typing; storing terminal output server-side.
- Open: published npm name (`terminal-buddy` is taken; see docs/decisions.md).

## Brand Commitments
- Name: Terminal Buddy. A standalone open-source product (MIT).
- A small nod to Fits and Fixes: warm yellow means "running". Nothing else is co-branded.
- Binding look (owner's decision, SCOPE.md §6): light pastel, soft 3D, frosted glass.
- Portfolio and demo piece: must film well (live build, error ping, re-run tap).

## Evidence on Hand
None yet: no users, stars, testimonials or benchmarks. Do not invent any.

## Product Principles
1. A glance answers the question: status, time and the last meaningful line come before everything else.
2. Safe by construction: the phone triggers saved commands only, and the UI never suggests otherwise.
3. Errors get explained, not just shown.
4. It works on the first try on Windows, macOS and Linux.
5. 3D only where it earns it. The terminal view stays light and fast on a phone.

## Accessibility & Inclusion
WCAG 2.2 AA baseline: readable contrast for text on glass and in the terminal, reduced-motion support for every animation including 3D, status never shown by colour alone, and touch targets of 44px or more.
