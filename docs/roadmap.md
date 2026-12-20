# Roadmap

Status: `done` · `in review` (PR open) · `next` · `planned`

| Phase | Branch | Scope | Status |
|---|---|---|---|
| 0. Foundation | `phase-0-foundation` | Canvas engine, input (keys + swipe + on-screen pad), audio, high scores, arcade menu with routing, retro CRT styling, Snake ported and bugs fixed, agent docs | in review |
| 1. Block Drop | `phase-1-blocks` | Falling-block puzzler: 7 pieces, rotation with wall kicks, hold/next, line clears, levels, soft/hard drop | next |
| 2. Sky Siege | `phase-2-siege` | Fixed shooter: marching formation, shields, enemy fire, waves, bonus ship | planned |
| 3. Maze Chase | `phase-3-maze` | Maze game: pellets, 4 chasers with distinct behaviours, power pellets, tunnels, levels | planned |
| 4. Play Timer | `phase-4-timer` | Choose N minutes; countdown visible across games; end-of-session lock screen with "one more round" grace; optional vibrate/sound | planned |
| 5. Installable app | `phase-5-pwa` | Web manifest, icons, service worker (offline), fonts self-hosted, GitHub Pages deploy, phone layout pass | planned |

## Open items carried forward

- Web fonts currently load from fonts.cdnfonts.com and Google Fonts. Self-host
  them in Phase 5 so the app works offline (check the "Arcade" font's licence first).
- Unused 2024 sprites in `assets/`: keep or delete? (owner's call)
- Landscape phone layout: the touch controls sit below the board; consider
  side-by-side controls in landscape (Phase 5).

## Usage log (for cost calibration)

Token usage per phase, recorded so later phases can be estimated against the plan.

| Phase | Est. output | Actual output | Est. processed | Actual processed |
|---|---|---|---|---|
| 0 | 30–45k | 47k | 1.0–1.5M | 5.8M (5.7M cached re-reads) |

Phase 0 is the baseline for later phases. Most "processed" tokens are the fixed
agent instructions and tool list re-read on every step, so starting each phase
in a fresh session keeps that cost from growing.
