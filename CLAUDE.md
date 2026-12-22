# Billy's Arcade: agent guide

Read this first. It is the entry point for any AI agent (or person) picking up
work on this repo. Keep it short and current; put repo-wide history in `docs/decisions.md`.
Game-specific facts go only in that game's `AGENTS.md` (D-009).

## What this is

A framework-free retro arcade (vanilla JS, HTML, CSS) with several
classic-*style* games and a play timer for "structured distraction". The
target is a phone-installable web app (PWA). The repo is partly a learning
playground for plain browser APIs, so **no frameworks, no build step, no
runtime dependencies**.

## Where things are

| Path | What |
|---|---|
| `docs/roadmap.md` | Phases, status, what's next. **Update it when a phase changes state.** |
| `docs/sessions.md` | **Session plan**: who builds what, in which order, model choice, cost rules, definition of done, per-phase briefs. Read before starting a phase. |
| `docs/decisions.md` | Numbered decision log (why things are the way they are). Append, don't rewrite. |
| `src/main.js` | Arcade shell: menu, hash routing (`#/play/<id>`), game host (start/pause/game-over/scores). |
| `src/engine/` | Shared engine: `loop` (fixed timestep), `screen` (scaled canvas), `input` (keys/swipe/buttons → actions), `audio` (Web Audio sfx), `storage` (localStorage + high scores), `timer` (session play timer; the host uses it, games don't), `starfield` (page background). |
| `src/games/registry.js` | List of cabinets shown on the menu. |
| `src/games/<id>/` | One folder per game: `index.js` (definition), `logic.js` (pure rules, testable), `AGENTS.md` (game notes). |
| `styles/arcade.css` | All styling. Theme tokens are at the top (`:root`). |
| `scripts/session-usage.py` | Reports token usage for the session, for the usage log. |
| `tests/` | `*.test.js`: Node unit tests (`npm test`). `smoke.browser.mjs`: optional Playwright check. |
| `sw.js`, `manifest.webmanifest`, `src/pwa.js` | Offline/installable app. **When you add or remove a shipped file, update `PRECACHE` in `sw.js`** (`npm test` checks). |
| `assets/` | `fonts/` and `icons/`, both shipped. Games draw procedurally, so there are no sprites. |

## Game contract

A game module default-exports:

```js
export default {
  id, title, color,            // color = accent used for HUD, border and touch controls
  width, height,               // logical canvas size; the host scales it to fit
  controls: { dpad: true, a: 'Fire', b: null }, // touch buttons; dpad may be 'horizontal' (left/right only); a/b value is the label
  help: 'one line shown on the start screen',
  create(api) {
    return {
      reset(),                 // fresh game (called before first play and on retry)
      update(dt, input),       // fixed 1/60s step, only while playing
      render(ctx, timeSeconds) // every frame, in logical units
    };
  },
};
```

`api`: `setScore(n)`, `gameOver(score, { won })`, `sfx.play(name)` / `sfx.tone({...})`.
`input`: `held(action)`, `pressed(action)`, `pressedList()`, with actions
`up down left right a b pause`. The host owns pause, start and game-over, so
games don't handle `pause`.

To add a game: create `src/games/<id>/`, add it to `registry.js` with
`status: 'ready'` and `load: () => import('./<id>/index.js')`, add an icon to
`ICONS` in `main.js`, put rules in `logic.js` with tests, and write its `AGENTS.md`.

## Conventions

- ES modules, 4-space indent, single quotes. Comment the *why*.
- Keep game rules in pure functions (`logic.js`) and rendering separate, so rules are unit-testable in Node.
- **Original names and art only.** Games follow classic genres but must not use trademarked names, characters or sprites (decision D-004).
- Respect `prefers-reduced-motion`. Every control must work by keyboard and by touch.
- Boards are "glass": draw the background with alpha (`rgba(7, 2, 15, 0.5)`), never opaque. `screen.begin()` clears each frame, so the starfield shows through.
- Storage can fail: always go through `src/engine/storage.js`.

## Running and checking

```sh
npm start                                  # python3 -m http.server 8000, then open http://localhost:8000
npm test                                   # unit tests, no install needed
node tests/smoke.browser.mjs screenshots   # with the server running; needs Playwright
```

ES modules don't load from `file://`, so always use a local server.

## Workflow

- Starting a session: read this file, then `docs/sessions.md`, then only your phase's brief. Don't spawn subagents; keep steps few (see the cost rules there).
- One branch and PR per phase: `phase-<n>-<slug>`, PR into `main` (stack on the previous branch if it isn't merged).
- At the end of a phase: update `docs/roadmap.md`, log new decisions in
  `docs/decisions.md`, update the game's `AGENTS.md`, run the tests and smoke check,
  and record token usage in the roadmap (`python3 scripts/session-usage.py`).
- PRs: `gh pr create` doesn't work here (GraphQL is blocked). Use
  `gh api repos/Billyhaine/billys-arcade/pulls -f title=... -f head=... -f base=... -F body=@file`.
