/**
 * Block Drop rules: pure functions over a plain state object, no DOM.
 * The board is `rows` arrays of `cols` cells; 0 is empty, otherwise the piece
 * type letter that filled it (used for colouring).
 */

export const COLS = 10;
export const ROWS = 20;
export const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

export const LOCK_DELAY = 0.5; // seconds a grounded piece waits before locking
export const MAX_LOCK_RESETS = 15; // moves/rotations that may restart the delay
export const LINES_PER_LEVEL = 10;
export const NEXT_COUNT = 3;
const LINE_SCORES = [0, 100, 300, 500, 800];

// Spawn orientation, as [x, y] cells inside a square box of side `size`.
// Rotating clockwise maps (x, y) -> (size - 1 - y, x) within that box.
const SHAPES = {
    I: { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
    O: { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
    T: { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
    S: { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    Z: { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
    J: { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    L: { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
};

// Wall kicks: simple offsets tried in order after a rotation (columns, then one up).
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]];

/** Cells of a piece in rotation `rot` (0-3), relative to its box origin. */
export function cellsOf(type, rot) {
    const { size, cells } = SHAPES[type];
    let out = cells;
    for (let i = 0; i < ((rot % 4) + 4) % 4; i++) {
        out = out.map(([x, y]) => [size - 1 - y, x]);
    }
    return out;
}

export const emptyBoard = (cols = COLS, rows = ROWS) =>
    Array.from({ length: rows }, () => new Array(cols).fill(0));

/** Can this piece sit at (x, y)? Cells above the board are allowed; walls and stacks are not. */
export function collides(board, type, rot, x, y) {
    for (const [cx, cy] of cellsOf(type, rot)) {
        const bx = x + cx;
        const by = y + cy;
        if (bx < 0 || bx >= board[0].length || by >= board.length) return true;
        if (by >= 0 && board[by][bx]) return true;
    }
    return false;
}

/** Fisher-Yates shuffle of all seven pieces: every piece appears once per bag. */
export function makeBag(rng = Math.random) {
    const bag = [...TYPES];
    for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
}

export function levelFor(lines) {
    return Math.floor(lines / LINES_PER_LEVEL) + 1;
}

/** Seconds per row of natural fall. Level 1 is 1s; level 10 about 0.06s. */
export function gravityInterval(level) {
    return Math.max(0.02, Math.pow(0.8 - (level - 1) * 0.007, level - 1));
}

export function lineScore(lines, level) {
    return LINE_SCORES[Math.min(4, lines)] * level;
}

export function createState({ rng = Math.random, cols = COLS, rows = ROWS } = {}) {
    const s = {
        rng,
        board: emptyBoard(cols, rows),
        queue: [],
        piece: null,
        hold: null,
        holdUsed: false,
        score: 0,
        lines: 0,
        level: 1,
        over: false,
        fallAcc: 0,
        lockTimer: 0,
        lockResets: 0,
    };
    spawn(s);
    return s;
}

/** Upcoming piece types (does not consume them). */
export function peekNext(s, n = NEXT_COUNT) {
    while (s.queue.length < n + 1) s.queue.push(...makeBag(s.rng));
    return s.queue.slice(0, n);
}

function placeNew(s, type) {
    const { size, cells } = SHAPES[type];
    const top = Math.min(...cells.map(([, y]) => y));
    s.piece = { type, rot: 0, x: Math.floor((s.board[0].length - size) / 2), y: -top };
    s.fallAcc = 0;
    s.lockTimer = 0;
    s.lockResets = 0;
    if (collides(s.board, type, 0, s.piece.x, s.piece.y)) s.over = true;
}

/** Bring in the next piece from the bag. Sets `over` if there's no room. */
export function spawn(s) {
    peekNext(s);
    placeNew(s, s.queue.shift());
    s.holdUsed = false;
}

export function isGrounded(s) {
    const { type, rot, x, y } = s.piece;
    return collides(s.board, type, rot, x, y + 1);
}

/** Lock delay restarts when a grounded piece moves, up to a cap so it can't stall forever. */
function touched(s) {
    if (s.lockTimer > 0 && s.lockResets < MAX_LOCK_RESETS) {
        s.lockResets++;
        s.lockTimer = 0;
    }
}

export function tryMove(s, dx, dy = 0) {
    if (s.over) return false;
    const { type, rot, x, y } = s.piece;
    if (collides(s.board, type, rot, x + dx, y + dy)) return false;
    s.piece.x += dx;
    s.piece.y += dy;
    if (dy === 0) touched(s);
    return true;
}

/** Rotate clockwise (dir = 1) or anticlockwise (-1), trying wall kicks. */
export function tryRotate(s, dir = 1) {
    if (s.over) return false;
    const { type, rot, x, y } = s.piece;
    const next = (rot + dir + 4) % 4;
    for (const [kx, ky] of KICKS) {
        if (!collides(s.board, type, next, x + kx, y + ky)) {
            s.piece.rot = next;
            s.piece.x += kx;
            s.piece.y += ky;
            touched(s);
            return true;
        }
    }
    return false;
}

/** Row the piece would land on if dropped straight down. */
export function ghostY(s) {
    const { type, rot, x } = s.piece;
    let y = s.piece.y;
    while (!collides(s.board, type, rot, x, y + 1)) y++;
    return y;
}

/** One manual soft-drop step: +1 point if the piece actually moved. */
export function softDrop(s) {
    if (!tryMove(s, 0, 1)) return false;
    s.score += 1;
    s.fallAcc = 0;
    return true;
}

/** Drop to the ghost row (+2 per cell) and lock at once. */
export function hardDrop(s) {
    if (s.over) return { locked: false, cleared: 0 };
    const dist = ghostY(s) - s.piece.y;
    s.piece.y += dist;
    s.score += dist * 2;
    return { ...lockPiece(s), dist, locked: true };
}

/** Remove full rows; returns the new board and how many were removed. */
export function clearLines(board) {
    const kept = board.filter((row) => row.some((c) => !c));
    const cleared = board.length - kept.length;
    const blank = Array.from({ length: cleared }, () => new Array(board[0].length).fill(0));
    return { board: [...blank, ...kept], cleared };
}

/** Write the piece into the board, clear lines, score, level up, spawn the next piece. */
export function lockPiece(s) {
    const { type, rot, x, y } = s.piece;
    for (const [cx, cy] of cellsOf(type, rot)) {
        const by = y + cy;
        if (by < 0) {
            s.over = true; // locked entirely above the visible board
        } else {
            s.board[by][x + cx] = type;
        }
    }
    const rowsBefore = s.board.map((r) => r.every(Boolean));
    const result = clearLines(s.board);
    s.board = result.board;
    const clearedRows = rowsBefore.flatMap((full, i) => (full ? [i] : []));
    let leveledUp = false;
    if (result.cleared) {
        s.score += lineScore(result.cleared, s.level);
        s.lines += result.cleared;
        const level = levelFor(s.lines);
        leveledUp = level > s.level;
        s.level = level;
    }
    if (!s.over) spawn(s);
    return { cleared: result.cleared, clearedRows, leveledUp, over: s.over };
}

/** Swap with the hold slot (once per piece). Returns false if not allowed. */
export function holdPiece(s) {
    if (s.over || s.holdUsed) return false;
    const current = s.piece.type;
    if (s.hold) {
        placeNew(s, s.hold);
    } else {
        peekNext(s);
        placeNew(s, s.queue.shift());
    }
    s.hold = current;
    s.holdUsed = true;
    return true;
}

/**
 * Advance natural time by `dt` seconds. `soft` is true while soft-drop is held
 * (falls at least 20x faster, +1 per cell). Returns lock/clear info if the
 * piece locked during this call, otherwise null.
 */
export function advance(s, dt, { soft = false } = {}) {
    if (s.over) return null;
    const interval = soft ? Math.min(gravityInterval(s.level), 0.04) : gravityInterval(s.level);
    s.fallAcc += dt;
    while (s.fallAcc >= interval) {
        s.fallAcc -= interval;
        if (!tryMove(s, 0, 1)) {
            s.fallAcc = 0;
            break;
        }
        if (soft) s.score += 1;
    }
    if (isGrounded(s)) {
        s.lockTimer += dt;
        if (s.lockTimer >= LOCK_DELAY) return lockPiece(s);
    } else {
        s.lockTimer = 0;
    }
    return null;
}
