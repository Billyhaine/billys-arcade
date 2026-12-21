/**
 * Sky Siege rules: pure functions over a plain state object, no DOM.
 * Units are logical pixels; y grows downward. `update` advances the whole
 * game by dt seconds and returns a list of event names/objects for sound and effects.
 */

export const W = 360;
export const H = 480;

export const COLS = 11;
export const ROWS = 5;
export const SPACING_X = 26;
export const SPACING_Y = 22;
export const INV_W = 16;
export const INV_H = 12;
const MARGIN = 8; // formation turns around this far from the side walls
const STEP_X = 6;
const DROP = 12;

export const PLAYER_Y = H - 36; // top of the ship; invaders reaching this row end the game
export const PLAYER_W = 26;
export const PLAYER_H = 12;
const PLAYER_SPEED = 170;
const BULLET_SPEED = 380;
const BULLET_H = 8;
const BOMB_W = 4;
const BOMB_H = 10;
const MAX_BOMBS = 3;
export const LIVES = 3;
const FREEZE_TIME = 0.9; // everything stops briefly when the ship is hit
const INVULN_TIME = 1.5;

export const SHIELD_CELL = 3;
export const SHIELD_COLS = 12;
export const SHIELD_ROWS = 8;
export const SHIELD_Y = 358;
const SHIELD_XS = [27, 117, 207, 297];

export const UFO_W = 24;
export const UFO_H = 10;
export const UFO_Y = 32;
const UFO_SPEED = 75;
const UFO_POINTS = [50, 100, 150, 300];

const ROW_POINTS = [30, 20, 20, 10, 10];

/** Which sprite/type a formation row uses (0 top, 1 middle, 2 bottom). */
export const rowType = (row) => (row === 0 ? 0 : row < 3 ? 1 : 2);

function makeShield(x) {
    const cells = [];
    for (let r = 0; r < SHIELD_ROWS; r++) {
        const row = [];
        for (let c = 0; c < SHIELD_COLS; c++) {
            const chamfer = r === 0 && (c < 2 || c >= SHIELD_COLS - 2);
            const notch = r >= 5 && c >= 4 && c < SHIELD_COLS - 4;
            row.push(chamfer || notch ? 0 : 1);
        }
        cells.push(row);
    }
    return { x, y: SHIELD_Y, cells };
}

const makeShields = () => SHIELD_XS.map(makeShield);

export function createState({ rng = Math.random } = {}) {
    const s = {
        rng,
        wave: 1,
        lives: LIVES,
        score: 0,
        over: false,
        playerX: W / 2,
        bullet: null, // { x, y } (y is the top)
        bombs: [],
        shields: makeShields(),
        ufo: null, // { x, dir }
        ufoTimer: 15 + rng() * 10,
        bombTimer: 1,
        freeze: 0,
        invuln: 0,
    };
    startWave(s);
    return s;
}

/** Fresh formation for the current wave: lower and faster each time. */
export function startWave(s) {
    s.alive = Array.from({ length: ROWS }, () => new Array(COLS).fill(true));
    s.aliveCount = ROWS * COLS;
    s.ox = (W - ((COLS - 1) * SPACING_X + INV_W)) / 2;
    s.oy = 56 + Math.min(s.wave - 1, 6) * 10;
    s.dir = 1;
    s.frame = 0;
    s.stepTimer = 0;
    s.bombs = [];
    s.bullet = null;
    s.shields = makeShields();
}

export const invaderPos = (s, row, col) => ({
    x: s.ox + col * SPACING_X,
    y: s.oy + row * SPACING_Y,
});

/** Seconds between marching steps: fewer invaders march faster; later waves too. */
export function stepInterval(s) {
    const ratio = s.aliveCount / (ROWS * COLS);
    return Math.max(0.025, (0.02 + 0.63 * ratio) * Math.pow(0.92, s.wave - 1));
}

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Lowest living invader in a column, or -1. */
export function lowestInColumn(s, col) {
    for (let r = ROWS - 1; r >= 0; r--) if (s.alive[r][col]) return r;
    return -1;
}

function extents(s) {
    let minCol = COLS;
    let maxCol = -1;
    for (let c = 0; c < COLS; c++) {
        if (lowestInColumn(s, c) >= 0) {
            minCol = Math.min(minCol, c);
            maxCol = Math.max(maxCol, c);
        }
    }
    return { left: s.ox + minCol * SPACING_X, right: s.ox + maxCol * SPACING_X + INV_W };
}

/* ------------------------------------------------------------- shields */

/** The shield cell under a point, as { shield, row, col }, or null. */
export function shieldCellAt(s, x, y) {
    for (const shield of s.shields) {
        const col = Math.floor((x - shield.x) / SHIELD_CELL);
        const row = Math.floor((y - shield.y) / SHIELD_CELL);
        if (row >= 0 && row < SHIELD_ROWS && col >= 0 && col < SHIELD_COLS && shield.cells[row][col]) {
            return { shield, row, col };
        }
    }
    return null;
}

/** Chew a hole: the hit cell always goes, neighbours go about half the time. */
function erode(s, hit) {
    const { shield, row, col } = hit;
    for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
            const r = row + dr;
            const c = col + dc;
            if (r < 0 || r >= SHIELD_ROWS || c < 0 || c >= SHIELD_COLS) continue;
            if ((dr === 0 && dc === 0) || s.rng() < 0.5) shield.cells[r][c] = 0;
        }
    }
}

/**
 * First shield cell touched by a vertical span at x, sampled every 2px so fast
 * projectiles can't skip through. Upward shots check from the bottom edge first,
 * falling bombs from the top, so the nearest cell on the way in is hit.
 */
function shieldHitInSpan(s, x, y0, y1, upward) {
    if (upward) {
        for (let y = y1; y >= y0; y -= 2) {
            const hit = shieldCellAt(s, x, y);
            if (hit) return hit;
        }
    } else {
        for (let y = y0; y <= y1; y += 2) {
            const hit = shieldCellAt(s, x, y);
            if (hit) return hit;
        }
    }
    return null;
}

function eraseRect(s, rect) {
    for (const shield of s.shields) {
        for (let r = 0; r < SHIELD_ROWS; r++) {
            for (let c = 0; c < SHIELD_COLS; c++) {
                if (!shield.cells[r][c]) continue;
                const cell = { x: shield.x + c * SHIELD_CELL, y: shield.y + r * SHIELD_CELL, w: SHIELD_CELL, h: SHIELD_CELL };
                if (overlap(rect, cell)) shield.cells[r][c] = 0;
            }
        }
    }
}

/* ---------------------------------------------------------- formation */

/** One marching step: sideways, or down a row and turn around at the edge. */
export function marchStep(s) {
    const { left, right } = extents(s);
    const nextLeft = left + s.dir * STEP_X;
    const nextRight = right + s.dir * STEP_X;
    let dropped = false;
    if (nextLeft < MARGIN || nextRight > W - MARGIN) {
        s.oy += DROP;
        s.dir = -s.dir;
        dropped = true;
    } else {
        s.ox += s.dir * STEP_X;
    }
    s.frame = 1 - s.frame;

    let reached = false;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!s.alive[r][c]) continue;
            const { x, y } = invaderPos(s, r, c);
            eraseRect(s, { x, y, w: INV_W, h: INV_H });
            if (y + INV_H >= PLAYER_Y) reached = true;
        }
    }
    if (reached) s.over = true;
    return { dropped, reached };
}

/* -------------------------------------------------------------- player */

export function movePlayer(s, dx) {
    const half = PLAYER_W / 2 + 4;
    s.playerX = Math.min(W - half, Math.max(half, s.playerX + dx));
}

export const playerRect = (s) => ({ x: s.playerX - PLAYER_W / 2, y: PLAYER_Y, w: PLAYER_W, h: PLAYER_H });

/** One bullet at a time. Returns true if a shot was fired. */
export function fire(s) {
    if (s.bullet || s.freeze > 0 || s.over) return false;
    s.bullet = { x: s.playerX, y: PLAYER_Y - BULLET_H };
    return true;
}

/* -------------------------------------------------------------- update */

function dropBomb(s) {
    const cols = [];
    for (let c = 0; c < COLS; c++) if (lowestInColumn(s, c) >= 0) cols.push(c);
    if (!cols.length || s.bombs.length >= MAX_BOMBS) return;
    const col = cols[Math.floor(s.rng() * cols.length)];
    const row = lowestInColumn(s, col);
    const { x, y } = invaderPos(s, row, col);
    s.bombs.push({ x: x + INV_W / 2, y: y + INV_H });
}

function updateBullet(s, dt, events) {
    const b = s.bullet;
    if (!b) return;
    const prevY = b.y;
    b.y -= BULLET_SPEED * dt;
    if (b.y + BULLET_H < 0) {
        s.bullet = null;
        return;
    }
    const rect = { x: b.x - 1, y: b.y, w: 2, h: BULLET_H };

    // invaders
    for (let r = ROWS - 1; r >= 0; r--) {
        for (let c = 0; c < COLS; c++) {
            if (!s.alive[r][c]) continue;
            const pos = invaderPos(s, r, c);
            if (overlap(rect, { x: pos.x, y: pos.y, w: INV_W, h: INV_H })) {
                s.alive[r][c] = false;
                s.aliveCount--;
                s.score += ROW_POINTS[r];
                s.bullet = null;
                events.push({ type: 'invaderHit', x: pos.x + INV_W / 2, y: pos.y + INV_H / 2, row: r });
                return;
            }
        }
    }
    // bonus ship
    if (s.ufo && overlap(rect, { x: s.ufo.x, y: UFO_Y, w: UFO_W, h: UFO_H })) {
        const points = UFO_POINTS[Math.floor(s.rng() * UFO_POINTS.length)];
        s.score += points;
        events.push({ type: 'ufoHit', x: s.ufo.x + UFO_W / 2, y: UFO_Y + UFO_H / 2, points });
        s.ufo = null;
        s.ufoTimer = 20 + s.rng() * 10;
        s.bullet = null;
        return;
    }
    // enemy bombs (a shot cancels a bomb)
    for (let i = 0; i < s.bombs.length; i++) {
        const bomb = s.bombs[i];
        if (overlap(rect, { x: bomb.x - BOMB_W / 2, y: bomb.y, w: BOMB_W, h: BOMB_H })) {
            s.bombs.splice(i, 1);
            s.bullet = null;
            events.push({ type: 'bombShot', x: bomb.x, y: bomb.y });
            return;
        }
    }
    // shields
    const hit = shieldHitInSpan(s, b.x, b.y, prevY + BULLET_H, true);
    if (hit) {
        erode(s, hit);
        s.bullet = null;
        events.push({ type: 'shieldHit' });
    }
}

function updateBombs(s, dt, events) {
    const speed = 120 + (s.wave - 1) * 10;
    const player = playerRect(s);
    for (let i = s.bombs.length - 1; i >= 0; i--) {
        const bomb = s.bombs[i];
        const prevY = bomb.y;
        bomb.y += speed * dt;
        if (bomb.y > H) {
            s.bombs.splice(i, 1);
            continue;
        }
        const rect = { x: bomb.x - BOMB_W / 2, y: bomb.y, w: BOMB_W, h: BOMB_H };
        if (s.invuln <= 0 && overlap(rect, player)) {
            s.bombs.splice(i, 1);
            hitPlayer(s, events);
            return;
        }
        const hit = shieldHitInSpan(s, bomb.x, prevY, bomb.y + BOMB_H, false);
        if (hit) {
            erode(s, hit);
            s.bombs.splice(i, 1);
            events.push({ type: 'shieldHit' });
        }
    }
}

function hitPlayer(s, events) {
    s.lives--;
    s.freeze = FREEZE_TIME;
    s.bombs = [];
    s.bullet = null;
    events.push({ type: 'playerHit', x: s.playerX, y: PLAYER_Y + PLAYER_H / 2 });
    if (s.lives <= 0) {
        s.over = true;
        events.push({ type: 'over' });
    }
}

function updateUfo(s, dt) {
    if (s.ufo) {
        s.ufo.x += s.ufo.dir * UFO_SPEED * dt;
        if (s.ufo.x < -UFO_W - 2 || s.ufo.x > W + 2) {
            s.ufo = null;
            s.ufoTimer = 20 + s.rng() * 10;
        }
        return;
    }
    s.ufoTimer -= dt;
    if (s.ufoTimer <= 0 && s.aliveCount >= 8) {
        const dir = s.rng() < 0.5 ? 1 : -1;
        s.ufo = { x: dir > 0 ? -UFO_W : W, dir };
    }
}

/**
 * Advance by dt. `input.move` is -1/0/1 (held direction); `input.fire` is true while fire is held.
 * Returns an array of events: 'march', 'fire', 'invaderHit', 'ufoHit', 'bombShot',
 * 'shieldHit', 'playerHit', 'wave', 'over'.
 */
export function update(s, dt, input = {}) {
    const events = [];
    if (s.over) return events;

    if (s.freeze > 0) {
        s.freeze -= dt;
        if (s.freeze <= 0) {
            s.freeze = 0;
            s.playerX = W / 2;
            s.invuln = INVULN_TIME;
        }
        return events;
    }
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

    if (input.move) movePlayer(s, input.move * PLAYER_SPEED * dt);
    if (input.fire && fire(s)) events.push({ type: 'fire' });

    updateBullet(s, dt, events);
    updateBombs(s, dt, events);
    if (s.over) return events;

    updateUfo(s, dt);

    // formation: all cleared -> next wave
    if (s.aliveCount === 0) {
        s.wave++;
        startWave(s);
        s.bombTimer = 1.2;
        events.push({ type: 'wave', wave: s.wave });
        return events;
    }

    s.stepTimer += dt;
    const interval = stepInterval(s);
    if (s.stepTimer >= interval) {
        s.stepTimer -= interval;
        const result = marchStep(s);
        events.push({ type: 'march', frame: s.frame });
        if (result.reached) {
            events.push({ type: 'over' });
            return events;
        }
    }

    s.bombTimer -= dt;
    if (s.bombTimer <= 0) {
        dropBomb(s);
        s.bombTimer = (0.35 + s.rng() * 0.8) / (1 + 0.12 * (s.wave - 1));
    }
    return events;
}
