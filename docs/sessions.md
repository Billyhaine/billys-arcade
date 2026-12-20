# Session plan

How the remaining phases are split across agent sessions, and the rules for
keeping each one cheap. Written for an agent starting cold: read `CLAUDE.md`,
then this file, then only the docs for your own session.

## Order of work

| Session | Phases | Model | Branches (one PR each) |
|---|---|---|---|
| 1 | 1 Block Drop, then 2 Sky Siege | Sonnet | `phase-1-blocks`, `phase-2-siege` |
| 2 | 3 Maze Chase | Sonnet (Opus only if stuck on chaser behaviour) | `phase-3-maze` |
| 3 | 4 Play Timer + 5 Installable app | Haiku or Sonnet | `phase-4-timer`, `phase-5-pwa` |

Phase 0 (`phase-0-foundation`, PR #1) must be merged to `main` before Session 1 starts.

Branching: branch from up-to-date `main`. If the previous phase's PR is not
merged yet, branch from that phase's branch instead and set the new PR's base
to it (a stacked PR). Say so in the PR description.

## Cost rules (every session)

Why: most usage is the fixed instructions re-read on every step, so **the number
of steps matters far more than the amount of code**. Phase 0 used about 9% of a
5-hour window and about 2% of a week. Target: at most ~12% of a 5-hour window per
session. If you are well past that, stop and report rather than carrying on.

1. Do not spawn subagents. They start cold and pay the fixed cost again.
2. Write each game file in one large write. Avoid many small edits and re-reads.
3. Read only what you need: `CLAUDE.md`, this file, the phase brief below, the
   game contract in `src/main.js`, and `src/games/snake/` as the reference game.
4. Put checks into the browser smoke test as assertions (e.g. canvas exists, no
   console errors, score changes after input). View at most 2 screenshots per
   phase: one desktop, one phone.
5. No running commentary. Report once at the end.
6. Unit-test the rules in `logic.js` with `node --test`; that is the cheapest
   way to get confidence.
7. At the end of each phase run `python3 scripts/session-usage.py` and record
   the result in the usage log in `docs/roadmap.md`.

## Definition of done (every phase)

- Game registered in `src/games/registry.js` (`status: 'ready'`), icon added to `ICONS` in `src/main.js`.
- Rules in `logic.js` with passing tests; `npm test` green.
- Works with keyboard and touch (swipe and/or on-screen buttons); respects `prefers-reduced-motion`.
- High score and sound effects work through the shared engine.
- `src/games/<id>/AGENTS.md` written (status, rules, controls, known issues, ideas).
- `docs/roadmap.md` status and usage log updated; new decisions appended to `docs/decisions.md`.
- Smoke test extended and passing; PR opened with a short description and token usage.
- Original names and art only (D-004).

## Phase briefs

### Phase 1: Block Drop (`blocks`, accent `#00e5ff`)

- 10×20 board, 7 tetromino shapes (I O T S Z J L) in original colours. Use a
  7-bag randomiser.
- Controls: left/right move, up rotates clockwise, `a` rotates, `b` holds, down
  soft-drops, hard-drop on a dedicated action (touch: tap on the board or an
  on-screen button, keyboard: Space). Add `a`/`b` labels in `controls`.
- Rotation with simple wall kicks (try offsets 0, ±1, ±2 columns, and 1 up).
- Lock delay (~0.5s with reset on move, capped), gravity speeds up per level
  (every 10 lines), next-piece preview (show 3), hold slot, ghost piece.
- Scoring: 100/300/500/800 × level for 1/2/3/4 lines, +1 per soft-drop cell, +2 per hard-drop cell.
- The canvas is tall (portrait): choose a logical size like 320×640 and draw the
  side panel (next, hold, level, lines) inside the canvas.
- Tests: collision, rotation and kicks, line clears, bag fairness, scoring, game over on spawn collision.

### Phase 2: Sky Siege (`siege`, accent `#ff2bd6`)

- Player ship at the bottom moving left/right, one bullet on screen at a time (classic constraint) or a short cooldown; `a` fires.
- 5×11 formation that steps sideways, drops a row at the edges, and speeds up as invaders are destroyed. Original alien designs (2-frame animated pixel sprites drawn from small bitmaps).
- Enemies drop bombs from the lowest invader in a random column; 3 lives;
  4 destructible shields (per-pixel or per-block damage); occasional bonus ship across the top.
- Waves: each cleared wave restarts lower and slightly faster. Game over if invaders reach the ship's row or lives hit 0.
- Touch: swipe or left/right buttons to move, `a` button (hold) to fire. Set `controls: { dpad: false, a: 'Fire' }` and check the layout for left/right-only input (a two-button pad may be nicer than a full d-pad).
- Tests: formation stepping and edge drops, hit detection, shield damage, wave progression, scoring.

### Phase 3: Maze Chase (`maze`, accent `#ffe600`)

- Original maze layout (don't copy the classic one), about 21×21 tiles, pellets, 4 power pellets, a wrap-around side tunnel, and a bonus fruit.
- Player moves continuously along corridors and buffers the next turn. Original character, e.g. a chomping disc.
- 4 hunters with original names and distinct targeting, so the AI is
  readable: one chases directly, one targets a few tiles ahead of the player,
  one flanks using the first hunter's position, one wanders when close. Modes
  alternate between scatter (corners) and chase on a timer. Power pellets
  make them flee and edible for a limited time; eaten hunters return home.
- Levels get faster with shorter scatter phases. 3 lives.
- Keep the maze, movement and AI in pure functions in `logic.js`, with a
  seedable RNG, and test targeting, turning rules, tunnel wrap and mode timers.
  This is the hardest phase: build movement and a single chaser first.

### Phase 4: Play Timer

- Timer selector on the menu: 5, 10, 15, 20, 30 minutes, or off. Remember the last choice with `storage`.
- The countdown starts on the first game start and runs only while playing (paused when the game is paused or the app is in the background). Show remaining time in the HUD on every game.
- At zero: let the current game end (don't cut a round mid-play), then show a full-screen "Session complete" lock screen with time played and per-game best scores. One optional "5 more minutes" button, to be used at most once per session. Optional vibrate/sound on expiry (`navigator.vibrate`, sfx).
- Implement in the host (`src/main.js`, ideally in a new `src/engine/timer.js`), not in individual games (D-007).
- Tests: timer logic as a pure module (start, tick, pause, expiry, extension).

### Phase 5: Installable app

- `manifest.webmanifest` (name, short name, theme `#07020f`, display `standalone`, orientation portrait-primary), icons (192, 512, maskable; draw them as original SVG/PNG art), and `<link>`s in `index.html`.
- Service worker with a cache-first strategy for the app shell and games, versioned cache name, offline fallback; handle updates.
- Self-host the fonts and remove the CDN links (check the licence of the "Arcade" font and use an openly licensed alternative if it isn't permitted). Press Start 2P is OFL.
- Landscape phone layout: controls beside the board.
- Deploy to GitHub Pages (a workflow in `.github/workflows/`), noting that the owner may need to enable Pages in the repo settings and allow the workflow. Use relative URLs so it works under `/billys-arcade/`.
- Add install instructions to the README (iOS: Share → Add to Home Screen; Android: Install app).
- Optional later step: wrap with Capacitor for the app stores (D-005). Not in scope.

## Kickoff prompts

Paste one of these to start a session.

**Session 1**
> Read CLAUDE.md and docs/sessions.md in Billyhaine/billys-arcade. Build Phase 1 (Block Drop) then Phase 2 (Sky Siege), each on its own branch with its own PR, following the briefs and cost rules. No subagents, no running commentary; report once at the end with token usage.

**Session 2**
> Read CLAUDE.md and docs/sessions.md in Billyhaine/billys-arcade. Build Phase 3 (Maze Chase) on its own branch with a PR, following the brief and cost rules. Build movement and one chaser first. Report once at the end with token usage.

**Session 3**
> Read CLAUDE.md and docs/sessions.md in Billyhaine/billys-arcade. Build Phase 4 (Play Timer) then Phase 5 (Installable app), each on its own branch with its own PR, following the briefs and cost rules. Report once at the end with token usage.
