/**
 * Maze Chase rules: pure functions over a plain state object, no DOM.
 *
 * Coordinates are tiles. Every mover sits on a tile (`tx`, `ty`) and travels toward the
 * next one in `dir`; `prog` (0..1) is how far along it is. Turns are decided when a mover
 * arrives on a tile, so movement is exact and independent of frame rate.
 */

export const COLS = 21;
export const ROWS = 21;

// '#' wall, '.' pellet, 'o' power pellet, 'H' hunter house, '-' house gate, ' ' empty path.
// Row 10 is open at both edges: the wrap-around tunnel.
export const MAP = [
    '#####################',
    '#o.................o#',
    '#.###.####.####.###.#',
    '#.###.####.####.###.#',
    '#...................#',
    '#.###.#.#####.#.###.#',
    '#.....#.......#.....#',
    '#####.####.####.#####',
    '#####..###-###..#####',
    '#####..#HHHHH#..#####',
    '.......#HHHHH#.......',
    '#####..#HHHHH#..#####',
    '#####..#######..#####',
    '#...................#',
    '#.###.####.####.###.#',
    '#o..#...........#..o#',
    '###.#.#.#####.#.#.###',
    '#.....#.......#.....#',
    '#.#######.#.#######.#',
    '#...................#',
    '#####################',
];

export const START = { x: 10, y: 13 }; // player start, and where the bonus gem appears
export const HOME = { x: 10, y: 7 }; // just outside the house gate
const HOUSE_CENTRE_Y = 10;

export const DIRS = { up: { x: 0, y: -1 }, left: { x: -1, y: 0 }, down: { x: 0, y: 1 }, right: { x: 1, y: 0 } };
export const DIR_ORDER = ['up', 'left', 'down', 'right']; // tie-break order when two options are equally close
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

export const LIVES = 3;
const PELLET_POINTS = 10;
const POWER_POINTS = 50;
const FRUIT_POINTS = [100, 300, 500, 700, 1000];
const FRUIT_AT = [70, 170]; // pellets eaten when the gem appears
const FRUIT_TIME = 9;
const READY_TIME = 1.6;
const DEATH_TIME = 1.4;
const CLEAR_TIME = 1.6;
const COLLIDE = 0.6; // tiles apart at which player and hunter touch

// Alternating scatter/chase phases, in seconds (last chase never ends). Scatter phases shrink per level.
const MODE_PLAN = [7, 20, 7, 20, 5, 20, 5, Infinity];

export const HUNTERS = [
    { id: 'ember', corner: { x: 19, y: 1 }, start: { x: 10, y: 7 }, release: 0 },
    { id: 'lance', corner: { x: 1, y: 1 }, start: { x: 9, y: 10 }, release: 1 },
    { id: 'vice', corner: { x: 19, y: 19 }, start: { x: 10, y: 10 }, release: 4 },
    { id: 'wisp', corner: { x: 1, y: 19 }, start: { x: 11, y: 10 }, release: 7 },
];

/* ---------------------------------------------------------------- maze */

/** Can a normal mover stand on this tile? Walls, the gate and the house are closed. */
export function isOpen(x, y) {
    if (y < 0 || y >= ROWS) return false;
    const ch = MAP[y][(x + COLS) % COLS];
    return ch === '.' || ch === 'o' || ch === ' ';
}

// Walking distance from every open tile to HOME; eyes follow it downhill so they never get lost.
const HOME_DIST = (() => {
    const dist = new Map([[HOME.y * COLS + HOME.x, 0]]);
    const queue = [HOME];
    while (queue.length) {
        const { x, y } = queue.shift();
        for (const d of DIR_ORDER) {
            const nx = (x + DIRS[d].x + COLS) % COLS;
            const ny = y + DIRS[d].y;
            const key = ny * COLS + nx;
            if (isOpen(nx, ny) && !dist.has(key)) {
                dist.set(key, dist.get(y * COLS + x) + 1);
                queue.push({ x: nx, y: ny });
            }
        }
    }
    return dist;
})();

export const homeDistance = (x, y) => HOME_DIST.get(y * COLS + ((x + COLS) % COLS)) ?? Infinity;

function freshPellets() {
    const grid = MAP.map((row) => [...row].map((ch) => (ch === '.' ? 1 : ch === 'o' ? 2 : 0)));
    grid[START.y][START.x] = 0; // nothing to eat under the player's feet
    return grid;
}

const countPellets = (grid) => grid.flat().filter(Boolean).length;

/* --------------------------------------------------------------- state */

export const playerSpeed = (level) => 6.4 * (1 + 0.02 * Math.min(level - 1, 10));
export const hunterSpeed = (level) => 5.8 * (1 + 0.03 * Math.min(level - 1, 10));
export const frightDuration = (level) => Math.max(1.5, 7 - (level - 1) * 0.8);
/** Scatter phases get shorter every level; chase phases stay as they are. */
export const modeDuration = (level, index) =>
    index % 2 === 0 ? Math.max(1, MODE_PLAN[index] * Math.pow(0.85, level - 1)) : MODE_PLAN[index];

export function createState({ rng = Math.random } = {}) {
    const s = {
        rng,
        level: 1,
        lives: LIVES,
        score: 0,
        over: false,
        phase: 'ready', // ready | play | dying | clear
        timer: READY_TIME,
        pellets: freshPellets(),
        modeIndex: 0,
        modeTimer: 0,
        frightTimer: 0,
        chain: 0,
        eaten: 0,
        fruit: null, // { t } seconds left
    };
    s.pelletsLeft = countPellets(s.pellets);
    s.modeTimer = modeDuration(1, 0);
    resetPositions(s);
    return s;
}

export const mode = (s) => (s.modeIndex % 2 === 0 ? 'scatter' : 'chase');

function resetPositions(s) {
    s.player = { tx: START.x, ty: START.y, dir: null, prog: 0, last: 'left' };
    const scale = Math.pow(0.85, s.level - 1);
    s.hunters = HUNTERS.map((h) => ({
        id: h.id,
        tx: h.start.x,
        ty: h.start.y,
        dir: h.id === 'ember' ? 'up' : null,
        prog: 0,
        state: h.id === 'ember' ? 'active' : 'house', // house | leaving | active | frightened | eyes | entering
        releaseIn: h.release * scale,
        pendingReverse: false,
    }));
    s.frightTimer = 0;
    s.chain = 0;
}

export const entityPos = (e) => ({
    x: e.tx + (e.dir ? DIRS[e.dir].x * e.prog : 0),
    y: e.ty + (e.dir ? DIRS[e.dir].y * e.prog : 0),
});

/* -------------------------------------------------------------- movement */

/** Move an entity `dist` tiles along its direction, calling onArrive at each tile centre. */
function advance(e, dist, onArrive) {
    while (dist > 0 && e.dir) {
        const remaining = 1 - e.prog;
        if (dist < remaining) {
            e.prog += dist;
            return;
        }
        dist -= remaining;
        e.tx = (e.tx + DIRS[e.dir].x + COLS) % COLS;
        e.ty += DIRS[e.dir].y;
        e.prog = 0;
        onArrive(e);
    }
}

const canGo = (e, dir) => isOpen(e.tx + DIRS[dir].x, e.ty + DIRS[dir].y);

function movePlayer(s, dt, want, events) {
    const p = s.player;
    // turning back the way you came is allowed at any moment
    if (want && p.dir && want === OPPOSITE[p.dir]) {
        p.tx = (p.tx + DIRS[p.dir].x + COLS) % COLS;
        p.ty += DIRS[p.dir].y;
        p.prog = 1 - p.prog;
        p.dir = want;
        p.last = want;
    }
    if (!p.dir && want && canGo(p, want)) p.dir = want;
    if (p.dir) p.last = p.dir;

    advance(p, playerSpeed(s.level) * dt, (e) => {
        eat(s, e, events);
        // take the buffered turn if the way is open, otherwise carry straight on, otherwise stop
        if (want && canGo(e, want)) e.dir = want;
        else if (!canGo(e, e.dir)) e.dir = null;
        if (e.dir) e.last = e.dir;
    });
}

function eat(s, p, events) {
    const cell = s.pellets[p.ty][p.tx];
    if (cell) {
        s.pellets[p.ty][p.tx] = 0;
        s.pelletsLeft--;
        s.eaten++;
        if (cell === 2) {
            s.score += POWER_POINTS;
            startFright(s);
            events.push({ type: 'power' });
        } else {
            s.score += PELLET_POINTS;
            events.push({ type: 'pellet' });
        }
        if (FRUIT_AT.includes(s.eaten)) s.fruit = { t: FRUIT_TIME };
    }
    if (s.fruit && p.tx === START.x && p.ty === START.y) {
        const points = FRUIT_POINTS[Math.min(s.level - 1, FRUIT_POINTS.length - 1)];
        s.score += points;
        s.fruit = null;
        events.push({ type: 'fruit', points });
    }
}

function startFright(s) {
    s.frightTimer = frightDuration(s.level);
    s.chain = 0;
    for (const h of s.hunters) {
        if (h.state === 'active' || h.state === 'frightened') {
            h.state = 'frightened';
            h.pendingReverse = true;
        }
    }
}

/* --------------------------------------------------------------- hunters */

/** The tile each hunter is aiming for while chasing. Each has its own idea. */
export function hunterTarget(s, h) {
    const p = s.player;
    const dir = DIRS[p.dir ?? p.last];
    const ahead = (n) => ({ x: p.tx + dir.x * n, y: p.ty + dir.y * n });
    const corner = HUNTERS.find((x) => x.id === h.id).corner;
    if (mode(s) === 'scatter') return corner;
    switch (h.id) {
        case 'ember': // straight at the player
            return { x: p.tx, y: p.ty };
        case 'lance': // four tiles ahead of the player
            return ahead(4);
        case 'vice': {
            // flank: reflect Ember's tile through the point two tiles ahead of the player
            const ember = s.hunters.find((x) => x.id === 'ember');
            const pivot = ahead(2);
            return { x: pivot.x * 2 - ember.tx, y: pivot.y * 2 - ember.ty };
        }
        default: {
            // wisp: chases from afar, loses nerve within eight tiles and heads for its corner
            const d2 = (h.tx - p.tx) ** 2 + (h.ty - p.ty) ** 2;
            return d2 > 64 ? { x: p.tx, y: p.ty } : corner;
        }
    }
}

/** Pick the open neighbour closest to the target; never turn back (unless boxed in). */
export function chooseDir(s, h, target) {
    const back = h.dir ? OPPOSITE[h.dir] : null;
    const options = DIR_ORDER.filter((d) => d !== back && canGo(h, d));
    if (!options.length) return back;
    if (h.state === 'frightened') return options[Math.floor(s.rng() * options.length)];
    let best = options[0];
    let bestD = Infinity;
    for (const d of options) {
        const d2 = (h.tx + DIRS[d].x - target.x) ** 2 + (h.ty + DIRS[d].y - target.y) ** 2;
        if (d2 < bestD) {
            best = d;
            bestD = d2;
        }
    }
    return best;
}

/** Inside the house: slide to the middle column, then straight up and out through the gate. */
function leavingDir(h) {
    if (h.tx < HOME.x) return 'right';
    if (h.tx > HOME.x) return 'left';
    return h.ty > HOME.y ? 'up' : null;
}

function finishLeaving(h) {
    h.state = 'active';
    h.dir = 'up'; // outside the gate the only way is north
}

function hunterArrive(s, h) {
    switch (h.state) {
        case 'active':
        case 'frightened':
            if (h.pendingReverse) {
                h.dir = OPPOSITE[h.dir];
                h.pendingReverse = false;
            } else {
                h.dir = chooseDir(s, h, hunterTarget(s, h));
            }
            break;
        case 'eyes': {
            if (h.tx === HOME.x && h.ty === HOME.y) {
                h.state = 'entering';
                h.dir = 'down';
                break;
            }
            // follow the walking-distance map downhill (reversing is fine for eyes)
            let best = null;
            let bestD = Infinity;
            for (const d of DIR_ORDER) {
                if (!canGo(h, d)) continue;
                const dist = homeDistance(h.tx + DIRS[d].x, h.ty + DIRS[d].y);
                if (dist < bestD) {
                    best = d;
                    bestD = dist;
                }
            }
            h.dir = best;
            break;
        }
        case 'entering':
            if (h.ty >= HOUSE_CENTRE_Y) {
                h.state = 'leaving';
                h.releaseIn = 0;
                h.dir = leavingDir(h);
                if (!h.dir) finishLeaving(h);
            }
            break;
        case 'leaving': {
            const d = leavingDir(h);
            if (d) h.dir = d;
            else finishLeaving(h);
            break;
        }
    }
}

export function hunterSpeedFor(s, h) {
    const base = hunterSpeed(s.level);
    if (h.state === 'eyes') return 11;
    if (h.state === 'leaving' || h.state === 'entering') return 3.5;
    if (h.state === 'frightened') return 3.4;
    if (h.ty === 10 && (h.tx <= 5 || h.tx >= 15)) return base * 0.55; // the tunnel slows hunters
    return base;
}

function moveHunters(s, dt) {
    for (const h of s.hunters) {
        if (h.state === 'house') {
            h.releaseIn -= dt;
            if (h.releaseIn <= 0) {
                h.state = 'leaving';
                h.dir = null;
            }
            continue;
        }
        if (h.state === 'leaving' && !h.dir) {
            const d = leavingDir(h);
            if (d) h.dir = d;
            else finishLeaving(h);
        }
        if (h.dir) advance(h, hunterSpeedFor(s, h) * dt, (e) => hunterArrive(s, e));
    }
}

/* ---------------------------------------------------------------- update */

function checkCollisions(s, events) {
    const p = entityPos(s.player);
    for (const h of s.hunters) {
        if (h.state === 'house' || h.state === 'eyes' || h.state === 'entering') continue;
        const q = entityPos(h);
        if (Math.hypot(p.x - q.x, p.y - q.y) >= COLLIDE) continue;
        if (h.state === 'frightened') {
            s.chain++;
            const points = 200 * 2 ** (s.chain - 1);
            s.score += points;
            h.state = 'eyes';
            h.pendingReverse = false;
            events.push({ type: 'eatHunter', id: h.id, points, x: q.x, y: q.y });
        } else {
            s.lives--;
            s.phase = 'dying';
            s.timer = DEATH_TIME;
            s.fruit = null;
            events.push({ type: 'death' });
            return;
        }
    }
}

function tickTimers(s, dt, events) {
    if (s.frightTimer > 0) {
        s.frightTimer -= dt; // the scatter/chase clock waits while hunters are scared
        if (s.frightTimer <= 0) {
            s.frightTimer = 0;
            for (const h of s.hunters) if (h.state === 'frightened') h.state = 'active';
            events.push({ type: 'frightEnd' });
        }
    } else {
        s.modeTimer -= dt;
        if (s.modeTimer <= 0 && s.modeIndex < MODE_PLAN.length - 1) {
            s.modeIndex++;
            s.modeTimer = modeDuration(s.level, s.modeIndex);
            for (const h of s.hunters) if (h.state === 'active') h.pendingReverse = true;
            events.push({ type: 'mode', mode: mode(s) });
        }
    }
    if (s.fruit && (s.fruit.t -= dt) <= 0) s.fruit = null;
}

function nextLevel(s) {
    s.level++;
    s.pellets = freshPellets();
    s.pelletsLeft = countPellets(s.pellets);
    s.eaten = 0;
    s.fruit = null;
    s.modeIndex = 0;
    s.modeTimer = modeDuration(s.level, 0);
    resetPositions(s);
    s.phase = 'ready';
    s.timer = READY_TIME;
}

/**
 * Advance by dt. `input.dir` is the direction the player wants ('up'|'left'|'down'|'right'|null).
 * Events: pellet, power, eatHunter, fruit, death, frightEnd, mode, levelClear, level, ready, over.
 */
export function update(s, dt, input = {}) {
    const events = [];
    if (s.over) return events;

    if (s.phase !== 'play') {
        s.timer -= dt;
        if (s.timer > 0) return events;
        if (s.phase === 'ready') {
            s.phase = 'play';
        } else if (s.phase === 'dying') {
            if (s.lives <= 0) {
                s.over = true;
                events.push({ type: 'over' });
            } else {
                resetPositions(s);
                s.phase = 'ready';
                s.timer = READY_TIME;
                events.push({ type: 'ready' });
            }
        } else if (s.phase === 'clear') {
            nextLevel(s);
            events.push({ type: 'level', level: s.level });
        }
        return events;
    }

    tickTimers(s, dt, events);
    movePlayer(s, dt, input.dir ?? null, events);
    moveHunters(s, dt);
    checkCollisions(s, events);

    if (s.phase === 'play' && s.pelletsLeft === 0) {
        s.phase = 'clear';
        s.timer = CLEAR_TIME;
        events.push({ type: 'levelClear' });
    }
    return events;
}
