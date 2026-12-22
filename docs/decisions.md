# Decision log

Append new entries at the bottom; don't rewrite old ones. If a decision is
reversed, add a new entry that supersedes it.

Format: **D-NNN: title** (date, phase). Context → decision → consequences.

---

**D-001: Stay framework-free, no build step** (2026-12-21, phase 0)
The repo exists to learn plain JS/HTML/CSS. Decision: native ES modules,
no bundler, no npm runtime dependencies. `package.json` only holds scripts.
Consequence: must be served over HTTP (not `file://`); dev tooling
(Playwright for the smoke test) is optional and not a dependency.

**D-002: Games render to `<canvas>`, not DOM elements** (2026-12-21, phase 0)
The original Snake moved absolutely-positioned `<div>`s. That doesn't scale to
games with many moving sprites (invader formations, maze chasers) or smooth
animation. Decision: each game draws to a canvas with a fixed logical
resolution that the host scales to fit the screen at device-pixel sharpness.

**D-003: Fixed-timestep loop and abstract input actions** (2026-12-21, phase 0)
Game logic runs at a fixed 1/60s step so behaviour is the same on 60Hz and
120Hz phones. Keyboard, swipes and on-screen buttons all map to the actions
`up down left right a b pause`, so games are written once for every device.

**D-004: Original names and art** (2026-12-21, phase 0)
The games follow classic arcade genres, but the well-known titles, characters
and sprites are trademarked or protected. Decision: original names
(Block Drop, Sky Siege, Maze Chase) and original procedurally drawn art.
Game *mechanics* are fine to reproduce. This also keeps an app-store release possible.

**D-005: Phone delivery as a PWA first** (2026-12-21, phase 0)
Decision: installable web app (manifest + service worker, hosted on GitHub
Pages) rather than native wrappers. Free, no store review, works offline.
Capacitor wrapping for the App Store and Play Store stays an option later
(Apple US$99/yr, Google US$25 one-off).

**D-006: Pure rules modules with Node tests** (2026-12-21, phase 0)
Each game keeps its rules in `logic.js` (plain functions over a state object,
injectable RNG) and its drawing in `index.js`. Rules are tested with the
built-in `node --test`, with no test framework.

**D-007: The host owns game flow** (2026-12-21, phase 0)
Start screen, pause (button, Esc/P, auto-pause on tab or app switch), game
over, high scores (top 5 per game in localStorage) and the HUD are handled
once in `src/main.js`. Games only call `setScore` and `gameOver`. The Phase 4
play timer will hook in at this level too.

**D-008: Sessions are split by phase, with cost rules** (2026-12-21, phase 0)
Usage is dominated by the fixed agent instructions being re-read on every step,
so the number of steps matters more than the amount of code. Decision: one
fresh session per 1–2 phases (plan in `docs/sessions.md`), Sonnet for game
phases and Haiku/Sonnet for the PWA phase, no subagents (they pay the fixed
cost again), few large writes, assertions in the smoke test instead of many
screenshots, and token usage recorded per phase in `docs/roadmap.md`.
Consequence: all context a cold session needs lives in the repo docs.

**D-009: Keep agent docs brief; one home per fact** (2026-12-21, phase 1)
Decision: files agents read on every session (`CLAUDE.md`, `docs/sessions.md`, game
`AGENTS.md`) stay short, since they are re-read at every step and cost tokens. Game-specific
facts (rules, controls, quirks) live only in that game's `AGENTS.md`. `docs/decisions.md` is
for repo-wide decisions only.

**D-010: Play timer rules** (2026-12-22, phase 4)
One timer for the whole arcade session, owned by the host (`src/engine/timer.js`). It starts on
the first game start and counts only while a game is being played. At zero the current round is
allowed to finish, then a lock screen shows time played and best scores. One 5-minute extension
per session. Picking a time on the menu, even the same one, starts a fresh session, and the last
choice is remembered. Any non-negative minutes value in storage works, which keeps short test sessions easy.


**D-011: Installable, offline-first shell** (2026-12-22, phase 5)
No build step stays: `sw.js` precaches every shipped file by hand-kept list (`tests/pwa.test.js`
fails if it drifts) and serves cache-first. The Pages workflow stamps the cache name with the commit
hash, and the page asks before reloading, so a round is never interrupted. All URLs are relative so
the app works under `/billys-arcade/`. Fonts are self-hosted (Press Start 2P, SIL OFL); nothing loads from a CDN.
