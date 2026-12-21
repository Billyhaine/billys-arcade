import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    COLS, ROWS, TYPES, LOCK_DELAY, MAX_LOCK_RESETS,
    cellsOf, collides, makeBag, createState, peekNext, tryMove, tryRotate, ghostY,
    softDrop, hardDrop, clearLines, lockPiece, holdPiece, advance,
    gravityInterval, levelFor, lineScore, emptyBoard,
} from '../src/games/blocks/logic.js';

// deterministic rng: counts up so shuffles differ but are repeatable
const seeded = (seed = 1) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
};

/** State with a chosen current piece at the spawn position and an empty board. */
function withPiece(type, rot = 0) {
    const s = createState({ rng: seeded() });
    s.piece = { type, rot, x: 3, y: 0 };
    s.fallAcc = 0;
    s.lockTimer = 0;
    s.lockResets = 0;
    return s;
}

const fillRow = (board, y, except = []) => {
    for (let x = 0; x < COLS; x++) board[y][x] = except.includes(x) ? 0 : 'I';
};

test('every piece has four cells in every rotation', () => {
    for (const t of TYPES) for (let r = 0; r < 4; r++) assert.equal(cellsOf(t, r).length, 4);
});

test('four clockwise rotations return to the start; O never changes', () => {
    for (const t of TYPES) assert.deepEqual(cellsOf(t, 4), cellsOf(t, 0));
    const norm = (c) => c.map((p) => p.join()).sort();
    assert.deepEqual(norm(cellsOf('O', 1)), norm(cellsOf('O', 0)));
    assert.notDeepEqual(norm(cellsOf('I', 1)), norm(cellsOf('I', 0)));
});

test('collision: walls, floor, and stacked cells', () => {
    const b = emptyBoard();
    assert.equal(collides(b, 'O', 0, -1, 0), true);
    assert.equal(collides(b, 'O', 0, COLS - 1, 0), true);
    assert.equal(collides(b, 'O', 0, 0, ROWS - 1), true);
    assert.equal(collides(b, 'O', 0, 0, ROWS - 2), false);
    b[5][3] = 'T';
    assert.equal(collides(b, 'O', 0, 2, 4), true);
    assert.equal(collides(b, 'O', 0, 2, 3), false);
});

test('7-bag: each run of seven contains every piece exactly once', () => {
    const s = createState({ rng: seeded(7) });
    s.queue = [];
    const seen = [];
    for (let i = 0; i < 70; i++) {
        s.piece = null;
        seen.push(peekNext(s, 1)[0]);
        s.queue.shift();
    }
    for (let i = 0; i < 70; i += 7) {
        assert.deepEqual([...seen.slice(i, i + 7)].sort(), [...TYPES].sort());
    }
    assert.deepEqual([...makeBag(seeded())].sort(), [...TYPES].sort());
});

test('peekNext shows three pieces and does not consume them', () => {
    const s = createState({ rng: seeded(3) });
    const a = peekNext(s);
    assert.equal(a.length, 3);
    assert.deepEqual(peekNext(s), a);
});

test('pieces spawn centred at the top', () => {
    const s = createState({ rng: seeded() });
    const xs = cellsOf(s.piece.type, 0).map(([x]) => s.piece.x + x);
    const ys = cellsOf(s.piece.type, 0).map(([, y]) => s.piece.y + y);
    assert.equal(Math.min(...ys), 0);
    assert.ok(Math.min(...xs) >= 3 && Math.max(...xs) <= 6);
});

test('moves are blocked by walls', () => {
    const s = withPiece('O');
    s.piece.x = 0;
    assert.equal(tryMove(s, -1), false);
    s.piece.x = COLS - 2;
    assert.equal(tryMove(s, 1), false);
    assert.equal(tryMove(s, -1), true);
});

test('rotation works in open space', () => {
    const s = withPiece('T');
    s.piece.y = 5;
    assert.equal(tryRotate(s, 1), true);
    assert.equal(s.piece.rot, 1);
    assert.equal(tryRotate(s, -1), true);
    assert.equal(s.piece.rot, 0);
});

test('wall kick: a vertical I against the left wall rotates by shifting right', () => {
    const s = withPiece('I', 1); // vertical: cells in box column 2
    s.piece.x = -2;
    s.piece.y = 5;
    assert.equal(collides(s.board, 'I', 1, -2, 5), false); // legal where it stands
    assert.equal(tryRotate(s, 1), true); // flat I is 4 wide, needs to move right
    assert.equal(s.piece.rot, 2);
    assert.ok(cellsOf('I', 2).every(([x]) => s.piece.x + x >= 0));
});

test('rotation is refused when no kick fits', () => {
    const s = withPiece('I', 0);
    s.piece.y = 8;
    // flat I at row y+1=9; wall it in so vertical doesn't fit anywhere
    for (let y = 5; y < 14; y++) for (let x = 0; x < COLS; x++) if (y !== 9) s.board[y][x] = 'Z';
    assert.equal(tryRotate(s, 1), false);
    assert.equal(s.piece.rot, 0);
});

test('ghost lands on the floor and on stacks', () => {
    const s = withPiece('O');
    assert.equal(ghostY(s), ROWS - 2);
    fillRow(s.board, ROWS - 1);
    assert.equal(ghostY(s), ROWS - 3);
});

test('line clear removes full rows and shifts the rest down', () => {
    const b = emptyBoard();
    fillRow(b, ROWS - 1);
    fillRow(b, ROWS - 2);
    b[ROWS - 3][4] = 'T';
    const { board, cleared } = clearLines(b);
    assert.equal(cleared, 2);
    assert.equal(board.length, ROWS);
    assert.equal(board[ROWS - 1][4], 'T');
    assert.ok(board[ROWS - 2].every((c) => !c));
});

test('rows with a gap are kept', () => {
    const b = emptyBoard();
    fillRow(b, ROWS - 1, [3]);
    assert.equal(clearLines(b).cleared, 0);
});

test('scoring: 100/300/500/800 times level', () => {
    assert.deepEqual([1, 2, 3, 4].map((n) => lineScore(n, 1)), [100, 300, 500, 800]);
    assert.equal(lineScore(4, 3), 2400);
    assert.equal(lineScore(0, 5), 0);
});

test('locking a piece that completes four rows scores 800 and counts lines', () => {
    const s = withPiece('I', 1); // vertical I
    for (let y = ROWS - 4; y < ROWS; y++) fillRow(s.board, y, [5]);
    s.piece.x = 5 - 2; // vertical I occupies box column 2
    s.piece.y = ROWS - 4 - 0; // cells at box rows 0..3
    const result = lockPiece(s);
    assert.equal(result.cleared, 4);
    assert.deepEqual(result.clearedRows, [ROWS - 4, ROWS - 3, ROWS - 2, ROWS - 1]);
    assert.equal(s.score, 800);
    assert.equal(s.lines, 4);
});

test('soft drop scores 1 per cell, hard drop 2 per cell', () => {
    const s = withPiece('O');
    assert.equal(softDrop(s), true);
    assert.equal(s.score, 1);
    const s2 = withPiece('O');
    const dist = ROWS - 2 - s2.piece.y;
    const r = hardDrop(s2);
    assert.equal(r.dist, dist);
    assert.equal(s2.score, dist * 2);
    assert.equal(s2.board[ROWS - 1][4], 'O'); // locked on the floor
    assert.ok(s2.piece); // next piece spawned
});

test('levels: one per ten lines, gravity gets faster', () => {
    assert.equal(levelFor(0), 1);
    assert.equal(levelFor(9), 1);
    assert.equal(levelFor(10), 2);
    assert.equal(levelFor(25), 3);
    for (let l = 1; l < 10; l++) assert.ok(gravityInterval(l + 1) < gravityInterval(l));
    for (let l = 1; l < 40; l++) assert.ok(gravityInterval(l + 1) <= gravityInterval(l));
    assert.equal(gravityInterval(40), 0.02); // floor: never faster than 50 rows/s
    assert.equal(gravityInterval(1), 1);
});

test('clearing ten lines raises the level and reports it', () => {
    const s = withPiece('I', 1);
    s.lines = 8;
    for (let y = ROWS - 4; y < ROWS; y++) fillRow(s.board, y, [5]);
    s.piece.x = 3;
    s.piece.y = ROWS - 4;
    const r = lockPiece(s);
    assert.equal(r.leveledUp, true);
    assert.equal(s.level, 2);
});

test('natural gravity moves the piece down on schedule', () => {
    const s = withPiece('O');
    advance(s, 0.5);
    assert.equal(s.piece.y, 0);
    advance(s, 0.5);
    assert.equal(s.piece.y, 1);
});

test('held soft-drop falls fast and scores per cell', () => {
    const s = withPiece('O');
    advance(s, 0.25, { soft: true });
    assert.ok(s.piece.y >= 5);
    assert.equal(s.score, s.piece.y); // one point per cell fallen
});

test('lock delay: a grounded piece locks after 0.5s, not before', () => {
    const s = withPiece('O');
    s.piece.y = ROWS - 2;
    assert.equal(advance(s, LOCK_DELAY - 0.1), null);
    const r = advance(s, 0.2);
    assert.ok(r && r.cleared === 0);
    assert.equal(s.board[ROWS - 1][4], 'O');
});

test('lock delay resets on move, but only a limited number of times', () => {
    const s = withPiece('O');
    s.piece.y = ROWS - 2;
    let dir = 1;
    for (let i = 0; i < MAX_LOCK_RESETS; i++) {
        assert.equal(advance(s, LOCK_DELAY - 0.1), null); // nearly locks...
        tryMove(s, dir); // ...a move restarts the delay
        dir = -dir;
    }
    assert.equal(s.lockResets, MAX_LOCK_RESETS);
    assert.equal(advance(s, LOCK_DELAY - 0.1), null);
    tryMove(s, dir); // no reset left: the timer keeps running
    assert.ok(advance(s, 0.2), 'piece locks once the resets are used up');
});

test('hold: swaps once per piece, first hold takes the next piece', () => {
    const s = createState({ rng: seeded(5) });
    const first = s.piece.type;
    const upcoming = peekNext(s, 1)[0];
    assert.equal(holdPiece(s), true);
    assert.equal(s.hold, first);
    assert.equal(s.piece.type, upcoming);
    assert.equal(holdPiece(s), false); // already used for this piece
    s.holdUsed = false;
    const current = s.piece.type;
    assert.equal(holdPiece(s), true);
    assert.equal(s.piece.type, first);
    assert.equal(s.hold, current);
});

test('hold becomes available again after a piece locks', () => {
    const s = createState({ rng: seeded(5) });
    holdPiece(s);
    hardDrop(s);
    assert.equal(s.holdUsed, false);
});

test('game over when a new piece spawns into the stack', () => {
    const s = createState({ rng: seeded(2) });
    for (let y = 0; y < 4; y++) fillRow(s.board, y, [0]); // blocks the spawn area, no full rows
    const r = lockPiece(s);
    assert.equal(r.over, true);
    assert.equal(s.over, true);
    assert.equal(tryMove(s, 1), false); // frozen once over
});

test('stacking pieces in the middle eventually ends the game', () => {
    const s = createState({ rng: seeded(9) });
    let drops = 0;
    while (!s.over && drops < 100) {
        hardDrop(s);
        drops++;
    }
    assert.equal(s.over, true);
    assert.ok(drops < 40);
});
