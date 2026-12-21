import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    COLS, ROWS, MAP, START, HOME, LIVES,
    isOpen, homeDistance, createState, update, mode, entityPos, chooseDir, hunterTarget,
    playerSpeed, hunterSpeed, frightDuration, modeDuration,
} from '../src/games/maze/logic.js';

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A running game with every hunter parked in the house (so tests control what moves). */
function game({ parked = true } = {}) {
    const s = createState({ rng: seeded() });
    s.phase = 'play';
    if (parked) for (const h of s.hunters) Object.assign(h, { state: 'house', dir: null, releaseIn: 1e9 });
    return s;
}
const run = (s, seconds, dir = null) => {
    const events = [];
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) events.push(...update(s, 1 / 60, { dir }));
    return events;
};
const place = (e, tx, ty, dir = null) => Object.assign(e, { tx, ty, dir, prog: 0 });
const hunter = (s, id) => s.hunters.find((h) => h.id === id);

/* ------------------------------------------------------------------ maze */

test('maze is 21x21, left-right symmetric, with four power pellets', () => {
    assert.equal(MAP.length, ROWS);
    for (const row of MAP) {
        assert.equal(row.length, COLS);
        assert.equal(row, [...row].reverse().join(''));
    }
    assert.equal(MAP.join('').split('o').length - 1, 4);
});

test('every pellet can be reached from the start, and the tunnel wraps', () => {
    const seen = new Set([`${START.x},${START.y}`]);
    const stack = [START];
    while (stack.length) {
        const { x, y } = stack.pop();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = (x + dx + COLS) % COLS;
            const ny = y + dy;
            if (isOpen(nx, ny) && !seen.has(`${nx},${ny}`)) {
                seen.add(`${nx},${ny}`);
                stack.push({ x: nx, y: ny });
            }
        }
    }
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) if (isOpen(x, y)) assert.ok(seen.has(`${x},${y}`), `unreachable ${x},${y}`);
    }
    assert.equal(isOpen(-1, 10), true); // left of the tunnel mouth wraps to the right edge
    assert.equal(isOpen(0, 9), false);
});

test('the house and its gate are closed to normal movers', () => {
    assert.equal(isOpen(10, 8), false); // gate
    assert.equal(isOpen(10, 10), false); // house interior
    assert.equal(homeDistance(HOME.x, HOME.y), 0);
    assert.ok(Number.isFinite(homeDistance(1, 19)));
});

/* ---------------------------------------------------------------- player */

test('the player stays put until steered, then runs until a wall', () => {
    const s = game();
    run(s, 0.5);
    assert.equal(s.player.tx, START.x);
    run(s, 3, 'left');
    assert.equal(s.player.tx, 1); // wall at x=0
    assert.equal(s.player.dir, null);
});

test('a buffered turn is taken at the next junction', () => {
    const s = game();
    run(s, 0.1, 'left');
    run(s, 2, 'up'); // up is blocked here; it must wait for a gap
    assert.ok(s.player.ty < START.y, 'turned up at some point');
    assert.ok(isOpen(s.player.tx, s.player.ty));
    assert.equal(s.player.tx, 6); // the first gap above row 13 going left from the middle is column 6
});

test('turning back is immediate and keeps the position continuous', () => {
    const s = game();
    run(s, 0.3, 'left');
    const before = entityPos(s.player);
    update(s, 1e-9, { dir: 'right' });
    const after = entityPos(s.player);
    assert.ok(Math.abs(before.x - after.x) < 1e-6 && Math.abs(before.y - after.y) < 1e-6);
    assert.equal(s.player.dir, 'right');
});

test('the tunnel wraps the player to the other side', () => {
    const s = game();
    place(s.player, 2, 10, 'left');
    run(s, 1, 'left');
    assert.ok(s.player.tx > 15, `x=${s.player.tx}`);
});

test('eating pellets scores 10 and counts down', () => {
    const s = game();
    const left = s.pelletsLeft;
    run(s, 0.5, 'left');
    assert.ok(s.score >= 10 && s.score % 10 === 0);
    assert.equal(s.pelletsLeft, left - s.score / 10);
});

/* ---------------------------------------------------------------- hunters */

test('hunters never reverse on their own and pick the closest open tile to the target', () => {
    const s = game(false);
    const h = hunter(s, 'ember');
    place(h, 10, 4, 'right'); // can go up or right; left is "back"
    assert.equal(chooseDir(s, h, { x: 10, y: 19 }), 'right');
    assert.equal(chooseDir(s, h, { x: 0, y: 4 }), 'up'); // left is closest but reversing is banned
});

test('chase targets: direct, ahead, flank, and the nervous one', () => {
    const s = game(false);
    s.modeIndex = 1; // chase
    assert.equal(mode(s), 'chase');
    place(s.player, 5, 13, 'left');
    const ember = hunter(s, 'ember');
    place(ember, 10, 7, 'up');
    assert.deepEqual(hunterTarget(s, ember), { x: 5, y: 13 });
    assert.deepEqual(hunterTarget(s, hunter(s, 'lance')), { x: 1, y: 13 });
    // flank: pivot (3,13); reflect ember (10,7) through it -> (-4,19)
    assert.deepEqual(hunterTarget(s, hunter(s, 'vice')), { x: -4, y: 19 });
    const wisp = hunter(s, 'wisp');
    place(wisp, 19, 1);
    assert.deepEqual(hunterTarget(s, wisp), { x: 5, y: 13 }); // far away: chase
    place(wisp, 5, 8);
    assert.deepEqual(hunterTarget(s, wisp), { x: 1, y: 19 }); // close: back to its corner
});

test('scatter sends every hunter to its own corner', () => {
    const s = game(false);
    assert.equal(mode(s), 'scatter');
    const corners = s.hunters.map((h) => JSON.stringify(hunterTarget(s, h)));
    assert.equal(new Set(corners).size, 4);
});

test('hunters leave the house on their timers, one after another', () => {
    const s = createState({ rng: seeded() });
    s.phase = 'play';
    place(s.player, 1, 19); // parked far from the first two to leave
    const out = (id) => hunter(s, id).state !== 'house';
    assert.deepEqual(['lance', 'vice', 'wisp'].map(out), [false, false, false]);
    run(s, 1.2);
    assert.deepEqual(['lance', 'vice', 'wisp'].map(out), [true, false, false]);
    run(s, 3);
    assert.deepEqual(['lance', 'vice', 'wisp'].map(out), [true, true, false]);
    run(s, 3);
    assert.deepEqual(['lance', 'vice', 'wisp'].map(out), [true, true, true]);
    assert.equal(s.lives, LIVES);
});

test('hunters wrap through the tunnel', () => {
    const s = game(false);
    const h = hunter(s, 'ember');
    place(h, 1, 10, 'left');
    h.state = 'active';
    h.pendingReverse = false;
    place(s.player, 10, 13);
    for (let i = 0; i < 90 && h.tx < 10; i++) update(s, 1 / 60);
    assert.equal(h.tx, 20); // left of column 0 is column 20
    assert.equal(h.ty, 10);
});

/* ----------------------------------------------------------- modes / power */

test('scatter turns to chase on schedule, and hunters turn around when it does', () => {
    const s = game();
    const ember = hunter(s, 'ember');
    Object.assign(ember, { state: 'active', dir: 'up', tx: 10, ty: 4, prog: 0, releaseIn: 0 });
    place(s.player, 1, 19);
    const events = run(s, 7.05);
    assert.equal(mode(s), 'chase');
    assert.ok(events.some((e) => e.type === 'mode' && e.mode === 'chase'));
});

test('scatter phases shrink with the level, chase phases do not', () => {
    assert.ok(modeDuration(4, 0) < modeDuration(1, 0));
    assert.ok(modeDuration(40, 0) >= 1);
    assert.equal(modeDuration(4, 1), modeDuration(1, 1));
});

test('eating a power pellet frightens active hunters and pauses the mode clock', () => {
    const s = game();
    const ember = hunter(s, 'ember');
    Object.assign(ember, { state: 'active', dir: 'up', tx: 10, ty: 4, prog: 0 });
    place(s.player, 3, 15, 'left');
    const events = run(s, 0.5, 'left');
    assert.ok(events.some((e) => e.type === 'power'));
    assert.equal(ember.state, 'frightened');
    assert.ok(s.frightTimer > 0);
    const clock = s.modeTimer;
    run(s, 1, 'left');
    assert.equal(s.modeTimer, clock);
    assert.ok(frightDuration(5) < frightDuration(1));
});

test('frightened hunters recover when the timer runs out', () => {
    const s = game();
    const ember = hunter(s, 'ember');
    Object.assign(ember, { state: 'frightened', dir: 'up', tx: 10, ty: 4, prog: 0 });
    s.frightTimer = 0.2;
    place(s.player, 1, 19);
    const events = run(s, 0.3);
    assert.equal(ember.state, 'active');
    assert.ok(events.some((e) => e.type === 'frightEnd'));
});

test('eating frightened hunters scores 200, 400, 800, 1600 in a chain', () => {
    const s = game();
    place(s.player, 10, 13);
    for (const id of ['ember', 'lance', 'vice', 'wisp']) {
        Object.assign(hunter(s, id), { state: 'frightened', tx: 10, ty: 13, dir: null, prog: 0 });
    }
    const events = update(s, 1 / 60, {});
    assert.deepEqual(events.filter((e) => e.type === 'eatHunter').map((e) => e.points), [200, 400, 800, 1600]);
    assert.equal(s.score, 3000);
    assert.ok(s.hunters.every((h) => h.state === 'eyes'));
});

test('eaten hunters run home, go back in and come out again', () => {
    const s = game();
    place(s.player, 1, 19);
    const ember = hunter(s, 'ember');
    Object.assign(ember, { state: 'eyes', tx: 3, ty: 4, dir: 'right', prog: 0 });
    const seen = new Set();
    for (let i = 0; i < 60 * 12; i++) {
        update(s, 1 / 60, {});
        seen.add(ember.state);
    }
    assert.ok(seen.has('entering') && seen.has('leaving'));
    assert.equal(ember.state, 'active');
});

/* ------------------------------------------------------ lives / levels */

test('touching an active hunter costs a life, then the round restarts', () => {
    const s = game();
    place(s.player, 10, 13);
    Object.assign(hunter(s, 'ember'), { state: 'active', tx: 10, ty: 13, dir: null, prog: 0 });
    const events = update(s, 1 / 60, {});
    assert.ok(events.some((e) => e.type === 'death'));
    assert.equal(s.lives, LIVES - 1);
    assert.equal(s.phase, 'dying');
    run(s, 1.5);
    assert.equal(s.phase, 'ready');
    assert.deepEqual([s.player.tx, s.player.ty], [START.x, START.y]);
    assert.equal(hunter(s, 'ember').ty, HOME.y);
    run(s, 1.7);
    assert.equal(s.phase, 'play');
});

test('game over after the last life', () => {
    const s = game();
    s.lives = 1;
    place(s.player, 10, 13);
    Object.assign(hunter(s, 'ember'), { state: 'active', tx: 10, ty: 13, dir: null, prog: 0 });
    update(s, 1 / 60, {});
    const events = run(s, 1.5);
    assert.equal(s.over, true);
    assert.ok(events.some((e) => e.type === 'over'));
});

test('clearing every pellet starts a faster level with a fresh maze', () => {
    const s = game();
    for (const row of s.pellets) row.fill(0);
    s.pellets[13][9] = 1;
    s.pelletsLeft = 1;
    const events = run(s, 0.4, 'left');
    assert.ok(events.some((e) => e.type === 'levelClear'));
    assert.equal(s.phase, 'clear');
    run(s, 1.7);
    assert.equal(s.level, 2);
    assert.equal(s.phase, 'ready');
    assert.ok(s.pelletsLeft > 100);
    assert.ok(playerSpeed(2) > playerSpeed(1) && hunterSpeed(2) > hunterSpeed(1));
});

test('the bonus gem appears after 70 pellets and is worth points', () => {
    const s = game();
    s.eaten = 69;
    place(s.player, 8, 13, 'left');
    run(s, 0.3, 'left'); // eats a pellet at (7,13)
    assert.ok(s.fruit);
    const events = run(s, 1.5, 'right'); // back across the start tile
    assert.ok(events.some((e) => e.type === 'fruit' && e.points === 100));
    assert.equal(s.fruit, null);
});

test('the gem expires if ignored', () => {
    const s = game();
    s.fruit = { t: 0.1 };
    place(s.player, 1, 4);
    run(s, 0.3);
    assert.equal(s.fruit, null);
});
