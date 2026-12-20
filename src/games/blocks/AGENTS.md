# Block Drop: game notes

**Status:** done (phase 1). Falling-block puzzler in the classic genre; original name and colours.

## Rules (as implemented in `logic.js`)

- 10×20 board, seven pieces (I O T S Z J L) from a 7-bag. Spawn is centred on the top row.
- Rotation is clockwise only (`up`), with simple wall kicks tried in order:
  0, -1, +1, -2, +2 columns, then 1 up. No per-piece kick tables.
- Gravity is `(0.8 - 0.007 * (level - 1)) ^ (level - 1)` seconds per row, floored at 0.02s.
  Level goes up every 10 lines.
- Lock delay 0.5s once grounded. A move or rotation restarts it, at most 15 times per piece.
- Hold swaps once per piece; it is available again after a lock. The first hold takes the next piece.
- Scoring: 100/300/500/800 × level for 1–4 lines, +1 per soft-drop cell, +2 per hard-drop cell.
- Game over when a new piece spawns into occupied cells (or locks fully above the board).
- Preview shows the next 3 pieces. A ghost outline shows where the piece will land.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | ← → (A/D), held keys auto-repeat | d-pad, or swipe left/right on the board |
| Rotate | ↑ (W) | d-pad up, or swipe up |
| Soft drop | ↓ (S), held | d-pad down (held), or swipe down |
| Hard drop | Space / Z / Enter (`a`) | "Drop" button, or tap the board |
| Hold | X / Shift (`b`) | "Hold" button |

Space is `a` in the shared key map, so `a` means hard drop here and rotation lives on `up`.

## Implementation notes

- Canvas is 400×600 logical (portrait); the side panel (hold, next, level, lines) is drawn inside it.
- `update()` ignores the presses of its first step after being idle (ready, paused, game over).
  The host starts or resumes on the same key press, so without this the start key
  would also hard-drop the first piece.
- Left/right auto-repeat: 0.17s delay, then every 0.05s (`DAS`/`ARR` in `index.js`). Swipes are
  presses with no hold, so they move one cell per swipe segment.
- Line-clear flash is skipped under `prefers-reduced-motion`.

## Known issues / ideas (not scheduled)

- No T-spins, combos, back-to-back bonus or per-piece kick tables (SRS).
- No pre-lock "sonic" drop (hard drop always locks at once).
- Ideas: marathon/sprint modes, rotate anticlockwise on a second button, line-clear particles.
