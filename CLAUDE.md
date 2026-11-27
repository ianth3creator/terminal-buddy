# Terminal Buddy

Open-source tool to watch laptop terminal runs from a phone. Read SCOPE.md first: purpose, features, architecture, phases, design direction, decisions log.

## First session setup (do this once, then tick it off in docs/decisions.md)
Run from this folder:
1. `npx -y skills add emilkowalski/skills`
2. `npx -y skills add pbakaus/impeccable`
3. `npx -y skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"`
4. `claude mcp add playwright -s project -- npx -y @playwright/mcp@latest`
If an installer asks, choose Claude Code and this project. Figma MCP is set up by hand (see SCOPE.md §7).

## Rules
- Style: light pastel soft 3D + glass (SCOPE.md §6). React Three Fiber/Drei for 3D, CSS backdrop-filter for panels.
- Use the design skills (emil-design-eng, impeccable, design-taste-frontend) for any UI work; check UI with Playwright.
- Security: the phone may only trigger saved commands. Never add free-form remote typing.
- Error explainer: built-in rules first; Gemini (user's free key) is optional.
- Keep this file short; record decisions in docs/decisions.md.
