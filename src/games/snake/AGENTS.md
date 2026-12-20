# Snake: game notes

**Status:** done (phase 0). The original 2024 game, rebuilt on the canvas engine.

## Rules (as implemented in `logic.js`)

- 20×20 grid; the snake starts with 3 cells, heading right, on the middle row.
- Walls kill (no wrap-around). Biting any body cell kills, except the tail
  cell that is moving away on the same step.
- Food spawns on a random free cell anywhere on the board. If there is no
  free cell, the player wins.
- 10 points per food. The move interval starts at 0.15s and drops by 3ms
  per food, down to 0.065s.
- Turns are queued (max 2), so quick double-taps like up-then-left both apply.
  Reversing and repeating the current direction are ignored.

## Controls

Arrows / WASD, swipe on the board, or the on-screen d-pad. A tap or any
direction starts the game; Esc/P pauses.

## Bugs fixed from the 2024 version

- `case 'd' || 'ArrowRight':` only matched `d`, so Right/Down/Left arrows did nothing.
- Food could never spawn in the last row or column (random range was 0–19 on a 21-cell board).
- Two turns pressed between ticks could reverse the snake into itself. Fixed by the turn queue.
- The DOM/CSS-transition rendering was replaced by canvas.

## Ideas (not scheduled)

- Optional wrap-around mode.
- Bonus food that appears briefly for extra points.
- Smooth interpolated movement between cells.
