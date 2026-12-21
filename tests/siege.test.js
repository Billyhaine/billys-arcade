import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    W, COLS, ROWS, SPACING_X, INV_W, INV_H, PLAYER_Y, SHIELD_Y, SHIELD_CELL, LIVES,
    createState, startWave, invaderPos, stepInterval, marchStep, lowestInColumn,
    movePlayer, fire, update, shieldCellAt,
} from '../src/games/siege/logic.js';

const rng0 = () => 0; // always the first choice
const quiet = (s) => {
    s.bombTimer = 1e9; // no bombs unless a test wants them
    s.ufoTimer = 1e9;
    return s;
};
const fresh = (rng = rng0) => quiet(createState({ rng }));
const run = (s, seconds, input = {}) => {
    const events = [];
    for (let t = 0; t < seconds; t += 1 / 60) events.push(...update(s, 1 / 60, input));
    return events;
};
/** Put the player's bullet directly under an invader so the next step hits it. */
const shootAt = (s, r, c) => {
    const { x, y } = invaderPos(s, r, c);
    s.bullet = { x: x + INV_W / 2, y: y + INV_H + 2 };
};

test('starts with a full 5x11 formation, 3 lives and four intact shields', () => {
    const s = fresh();
    assert.equal(s.aliveCount, 55);
    assert.equal(s.lives, LIVES);
    assert.equal(s.shields.length, 4);
    assert.ok(s.shields.every((sh) => sh.cells.flat().some(Boolean)));
});

test('the formation steps sideways', () => {
    const s = fresh();
    const x = s.ox;
    const y = s.oy;
    marchStep(s);
    assert.ok(s.ox > x);
    assert.equal(s.oy, y);
});

test('at the edge it drops a row and reverses', () => {
    const s = fresh();
    s.ox = W - 8 - ((COLS - 1) * SPACING_X + INV_W); // right edge exactly at the margin
    const x = s.ox;
    const y = s.oy;
    const r = marchStep(s);
    assert.equal(r.dropped, true);
    assert.equal(s.ox, x); // dropped instead of stepping
    assert.ok(s.oy > y);
    assert.equal(s.dir, -1);
    marchStep(s);
    assert.ok(s.ox < x); // now heading left
});

test('with the outer columns gone the formation travels further before turning', () => {
    const s = fresh();
    for (let r = 0; r < ROWS; r++) {
        s.alive[r][COLS - 1] = false;
        s.alive[r][COLS - 2] = false;
    }
    s.aliveCount = 55 - 10;
    s.ox = W - 8 - ((COLS - 1) * SPACING_X + INV_W); // would have turned with a full formation
    assert.equal(marchStep(s).dropped, false);
});

test('fewer invaders march faster, later waves faster still', () => {
    const s = fresh();
    const full = stepInterval(s);
    s.aliveCount = 10;
    const few = stepInterval(s);
    assert.ok(few < full);
    s.aliveCount = 55;
    s.wave = 4;
    assert.ok(stepInterval(s) < full);
});

test('player moves and stays on screen', () => {
    const s = fresh();
    movePlayer(s, -1000);
    assert.ok(s.playerX > 0 && s.playerX < 30);
    movePlayer(s, 5000);
    assert.ok(s.playerX < W && s.playerX > W - 30);
});

test('only one bullet at a time', () => {
    const s = fresh();
    assert.equal(fire(s), true);
    assert.equal(fire(s), false);
    update(s, 1 / 60, { fire: true });
    assert.ok(s.bullet);
});

test('a bullet kills the invader it hits and scores by row', () => {
    const s = fresh();
    shootAt(s, 4, 3); // bottom row: 10 points
    const events = update(s, 1 / 60);
    assert.equal(s.alive[4][3], false);
    assert.equal(s.aliveCount, 54);
    assert.equal(s.score, 10);
    assert.equal(s.bullet, null);
    assert.equal(events.find((e) => e.type === 'invaderHit').row, 4);

    shootAt(s, 0, 5); // top row: 30 points
    update(s, 1 / 60);
    assert.equal(s.score, 40);
    shootAt(s, 2, 5); // middle: 20
    update(s, 1 / 60);
    assert.equal(s.score, 60);
});

test('a bullet that misses leaves the screen and frees the cannon', () => {
    const s = fresh();
    s.bullet = { x: 3, y: 10 }; // to the left of every invader
    run(s, 0.3);
    assert.equal(s.bullet, null);
});

test('bombs drop from the lowest invader in a random column', () => {
    const s = createState({ rng: rng0 });
    s.ufoTimer = 1e9;
    s.alive[4][0] = false; // column 0 now ends at row 3
    s.aliveCount = 54;
    s.bombTimer = 0;
    update(s, 1 / 60);
    assert.equal(s.bombs.length, 1);
    const { x, y } = invaderPos(s, lowestInColumn(s, 0), 0);
    assert.equal(s.bombs[0].x, x + INV_W / 2);
    assert.ok(s.bombs[0].y >= y + INV_H);
});

test('never more than three bombs in the air', () => {
    const s = fresh(Math.random);
    for (let i = 0; i < 10; i++) {
        s.bombTimer = 0;
        update(s, 0.001);
    }
    assert.ok(s.bombs.length <= 3);
});

test('a bomb that hits the ship costs a life, freezes play, then respawns with brief invulnerability', () => {
    const s = fresh();
    s.bombs.push({ x: s.playerX, y: PLAYER_Y - 5 });
    const events = update(s, 1 / 60);
    assert.equal(s.lives, LIVES - 1);
    assert.ok(events.some((e) => e.type === 'playerHit'));
    assert.ok(s.freeze > 0);
    const oy = s.oy;
    update(s, 0.1);
    assert.equal(s.oy, oy); // formation frozen
    run(s, 1);
    assert.equal(s.freeze, 0);
    assert.ok(s.invuln > 0);
    s.bombs.push({ x: s.playerX, y: PLAYER_Y - 5 });
    update(s, 1 / 60);
    assert.equal(s.lives, LIVES - 1); // invulnerable: bomb passes through
});

test('game over when the last life is lost', () => {
    const s = fresh();
    s.lives = 1;
    s.bombs.push({ x: s.playerX, y: PLAYER_Y - 5 });
    const events = update(s, 1 / 60);
    assert.equal(s.over, true);
    assert.ok(events.some((e) => e.type === 'over'));
});

test('game over when the formation reaches the ship row', () => {
    const s = fresh();
    s.oy = PLAYER_Y - 4 * 22 - INV_H - 1; // bottom row one pixel above the ship line
    assert.equal(marchStep(s).reached, false);
    s.oy += 12;
    assert.equal(marchStep(s).reached, true);
    assert.equal(s.over, true);
});

test('a bullet erodes the shield it hits', () => {
    const s = fresh();
    const shield = s.shields[0];
    const x = shield.x + 6 * SHIELD_CELL + 1;
    const before = shield.cells.flat().filter(Boolean).length;
    s.bullet = { x, y: SHIELD_Y + 8 * SHIELD_CELL + 4 }; // just below the shield bottom
    s.bullet.y = SHIELD_Y + 8 * SHIELD_CELL - 4;
    update(s, 1 / 60);
    const after = shield.cells.flat().filter(Boolean).length;
    assert.ok(after < before);
    assert.equal(s.bullet, null);
});

test('a falling bomb erodes a shield too', () => {
    const s = fresh();
    const shield = s.shields[1];
    s.bombs.push({ x: shield.x + 2 * SHIELD_CELL, y: SHIELD_Y - 12 });
    const before = shield.cells.flat().filter(Boolean).length;
    run(s, 0.2);
    assert.ok(shield.cells.flat().filter(Boolean).length < before);
    assert.equal(s.bombs.length, 0);
});

test('a bullet cancels a bomb', () => {
    const s = fresh();
    s.bullet = { x: 200, y: 300 };
    s.bombs.push({ x: 200, y: 290 });
    const events = update(s, 1 / 60);
    assert.equal(s.bombs.length, 0);
    assert.equal(s.bullet, null);
    assert.ok(events.some((e) => e.type === 'bombShot'));
});

test('invaders marching into a shield wear it away', () => {
    const s = fresh();
    const shield = s.shields[0];
    s.oy = SHIELD_Y - INV_H; // bottom row sits on the shields
    s.ox = shield.x - 2;
    const before = shield.cells.flat().filter(Boolean).length;
    marchStep(s);
    assert.ok(shield.cells.flat().filter(Boolean).length < before);
});

test('the bonus ship appears on its timer and is worth 50-300', () => {
    const s = createState({ rng: rng0 });
    s.bombTimer = 1e9;
    s.ufoTimer = 0;
    update(s, 1 / 60);
    assert.ok(s.ufo);
    s.ufo.x = 100;
    s.bullet = { x: 110, y: 44 }; // just under the saucer
    const events = update(s, 1 / 60);
    const hit = events.find((e) => e.type === 'ufoHit');
    assert.ok(hit);
    assert.ok([50, 100, 150, 300].includes(hit.points));
    assert.equal(s.score, hit.points);
    assert.equal(s.ufo, null);
});

test('no bonus ship when the formation is nearly gone', () => {
    const s = fresh();
    s.aliveCount = 5;
    s.ufoTimer = 0;
    update(s, 1 / 60);
    assert.equal(s.ufo, null);
});

test('clearing the formation starts a lower, faster wave with fresh shields', () => {
    const s = fresh();
    const interval1 = stepInterval(s);
    const oy1 = s.oy;
    for (let r = 0; r < ROWS; r++) s.alive[r].fill(false);
    s.aliveCount = 0;
    s.shields[0].cells[3].fill(0);
    const events = update(s, 1 / 60);
    assert.ok(events.some((e) => e.type === 'wave'));
    assert.equal(s.wave, 2);
    assert.equal(s.aliveCount, 55);
    assert.ok(s.oy > oy1);
    assert.ok(stepInterval(s) < interval1);
    assert.ok(s.shields[0].cells[3].some(Boolean));
});

test('wave start height stops getting lower after a point', () => {
    const s = fresh();
    s.wave = 20;
    startWave(s);
    s.wave = 30;
    const oy = s.oy;
    startWave(s);
    assert.equal(s.oy, oy);
    assert.ok(s.oy + (ROWS - 1) * 22 + INV_H < SHIELD_Y); // still starts above the shields
});

test('shieldCellAt only reports cells that exist', () => {
    const s = fresh();
    const sh = s.shields[0];
    assert.equal(shieldCellAt(s, sh.x + 1, SHIELD_Y + 1)?.shield, undefined); // chamfered corner
    assert.ok(shieldCellAt(s, sh.x + 6 * SHIELD_CELL, SHIELD_Y + 1));
    assert.equal(shieldCellAt(s, 1, 1), null);
});
