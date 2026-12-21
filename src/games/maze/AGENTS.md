# Maze Chase

**Status:** done (phase 3). Original maze, names and art (D-004).

## Rules (`logic.js`)

- 21×21 maze, left-right symmetric, 4 power pellets, a wrap-around tunnel on row 10, a
  hunter house (gate at 10,8). Tile-based: movers travel tile to tile and choose turns on arrival.
- Player: keeps moving until a wall; a buffered turn is taken at the next opening; reversing is instant.
  Speed 6.4 tiles/s, +2% per level (cap 10 levels).
- Hunters (Ember, Lance, Vice, Wisp) go to the nearest tile to a target, never reversing on their own:
  - Ember: the player's tile. Lance: 4 tiles ahead of the player.
  - Vice: reflects Ember's tile through the point 2 tiles ahead of the player.
  - Wisp: the player's tile from more than 8 tiles away, its corner when closer.
  - Scatter: each goes to its own corner. Release from the house at 0/1/4/7s (shorter per level).
- Mode clock: scatter 7, chase 20, scatter 7, chase 20, scatter 5, chase 20, scatter 5, then chase for good.
  Scatter phases shrink 15% per level. Hunters reverse when the mode changes. The clock pauses while hunters are scared.
- Power pellet: hunters flee (random turns, slower) for 7s minus 0.8s per level (min 1.5s). Eating them scores
  200/400/800/1600 in a chain; eyes return by shortest path, re-enter the house and leave again.
- Points: pellet 10, power 50, bonus gem 100–1000 by level (appears at 70 and 170 pellets eaten, 9s, at the start tile).
- 3 lives. A touch on an active hunter ends the round: 1.4s death animation, then everyone resets.
- All pellets eaten starts the next level (faster hunters). Scatter/chase and fright state reset each level.

## Controls

Arrows / WASD, swipe, or the d-pad. A tapped or swiped turn stays buffered for 0.7s.

## Quirks

- Hunter pathing is greedy distance to the target; only the eyes use a shortest-path map (`HOME_DIST`).
- Entering the tunnel, the mover is drawn off-canvas for a moment, then appears on the other side.
- Pulsing, flashing and chomping are reduced or skipped under `prefers-reduced-motion`.

## Not done

Extra lives by score, per-level maze layouts, hunters cutting corners in the tunnel, a "cruise" speed boost when few pellets remain.
