---
version: 1
slug: "src-screens-liverun-tsx"
primary_target: "src/screens/LiveRun.tsx"
related_targets: ["src/StyleBoard.tsx"]
---

## Scope
Live-run phone screen of the Terminal Buddy PWA (apps/web), plus the Phase 0 style board that shows its parts. Mode: Operate. Phone-first (390px), must hold at 360–430px and on desktop as a centred column.

## Job
Someone away from the laptop glances at the phone: is it OK, how long, what's it doing, and (on failure) what broke and re-run. States: running, passed, failed, idle/disconnected.

## Direction contract
THESIS: One glance answers "is it OK?". The run's state is a physical object, a soft 3D glass orb inside an elapsed/progress ring, not a pill in a list. Refuses the category default of a dense log-first terminal view with a status badge.
OWN-WORLD: Pastel gradient ground (lavender → peach → mint), frosted white glass chips and bars, one deep plum glass strip for terminal text. State colour lives in the orb and ring: warm yellow running, soft green passed, soft coral failed. Geist for UI, JetBrains Mono only for real output and commands.
STORY: The visitor sees state and time instantly, reads the latest output line, and acts: Stop while running; Re-run and a plain-English "What went wrong" on failure; Full log always one tap away.
FIRST VIEWPORT: Top row: paired laptop name with connection dot, menu button. Command title (24px) + mono command. Centred 280px dial: ring = progress (or elapsed sweep when no progress is reported), orb inside, status pill (icon + word + timer) overlapping the dial base. Three glass stat chips. Plum "Latest output" strip. Glass action bar pinned to the bottom with the primary action.
FORM: Glance dial, position 7 of 7 on the grounded list (dealt lead). seed:b047767e2c02908e
SIGNATURE: The orb breathes slowly while running and settles with one soft bounce when the run ends, shifting colour to its result; the ring sweep is the only continuous motion. Reduced motion: static orb, instant colour change.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Open
Full-log screen, pairing screen and saved-commands sheet are later surfaces in this world.
