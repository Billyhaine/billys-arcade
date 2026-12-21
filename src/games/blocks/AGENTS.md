# Block Drop

**Status:** done (phase 1). Original name and colours.

## Rules (`logic.js`)

- 10×20 board, 7 pieces from a 7-bag, spawn centred at the top. Next 3 shown, ghost outline.
- Rotation is clockwise only, with column kicks tried in order: 0, -1, +1, -2, +2, then 1 up (no per-piece tables).
- Gravity `(0.8 - 0.007*(level-1))^(level-1)` s/row, floor 0.02s. Level +1 per 10 lines.
- Lock delay 0.5s; a move or rotation restarts it, max 15 times per piece.
- Hold: once per piece, available again after a lock; first hold takes the next piece.
- Score: 100/300/500/800 × level for 1–4 lines, +1 per soft-drop cell, +2 per hard-drop cell.
- Game over when a new piece spawns into occupied cells.

## Controls

Left/right (A/D, auto-repeat 0.17s then 0.05s), up rotates, down soft-drops, `a` (Space/Z/Enter,
touch "Drop" or tap the board) hard-drops, `b` (X/Shift, touch "Hold") holds. Swipes move,
rotate and soft-drop. Space is `a` in the shared key map, so rotation is on `up`, not `a`.

## Quirks

- 400×600 portrait canvas; the side panel is drawn inside it.
- `update()` ignores presses on its first step after being idle: the host starts or resumes on
  the same key press, which would otherwise hard-drop the first piece.
- Line-clear flash is skipped under `prefers-reduced-motion`.

## Not done

T-spins, combos, SRS kick tables, anticlockwise rotation.
