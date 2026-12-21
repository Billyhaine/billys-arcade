# Sky Siege

**Status:** done (phase 2). Original name, sprites and colours.

## Rules (`logic.js`)

- 360×480 canvas. 5×11 formation steps sideways 6px per step and drops 12px at the edges
  (margin 8px). Step interval shrinks with fewer invaders and by ×0.92 per wave.
- One player bullet at a time; holding fire re-fires as soon as it clears. Bullets cancel bombs.
- Bombs fall from the lowest invader of a random column, max 3 in the air, faster per wave.
- 4 shields of 3px cells. Hits remove the cell and about half its neighbours; marching
  invaders wipe the cells they overlap. Shields are restored at the start of each wave.
- Points: 30 top row, 20 next two, 10 bottom two. Bonus ship crosses every 20–30s (not when
  fewer than 8 invaders remain) for 50/100/150/300.
- 3 lives. A hit freezes play for 0.9s, then respawns at centre with 1.5s invulnerability.
- Game over at 0 lives or when any invader's bottom reaches the ship's row.
- Each new wave starts 10px lower (capped at 6 waves) and faster.

## Controls

Left/right (arrows, A/D), fire on `a` (Space/Z/Enter, hold to keep firing). Touch: `controls.dpad`
is `'horizontal'` (left/right buttons only) plus a Fire button. Swiping on the board nudges the ship
22px per segment; tapping the board fires.

## Quirks

- Sprites are 8×6 bitmaps in `index.js`, drawn at 2×, two frames per type.
- Lives are drawn inside the canvas (bottom left), not in the host HUD.
- Bursts and ship blinking are skipped under `prefers-reduced-motion`.

## Not done

Extra lives, two-bullet power-ups, enemy types that shoot differently, a title-screen demo.
