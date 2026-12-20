// Run with: npm test  (or: node --test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, queueTurn, step, placeFood, POINTS_PER_FOOD } from '../src/games/snake/logic.js';

const fixedRng = () => 0; // always picks the first free cell

test('moves one cell in the current direction', () => {
    const s = createState({ rng: fixedRng });
    s.food = null;
    const head = { ...s.snake[0] };
    step(s);
    assert.deepEqual(s.snake[0], { x: head.x + 1, y: head.y });
    assert.equal(s.snake.length, 3);
});

test('ignores reversing straight into itself', () => {
    const s = createState();
    assert.equal(queueTurn(s, 'left'), false);
    assert.equal(queueTurn(s, 'up'), true);
});

test('two quick turns between steps both apply, in order', () => {
    const s = createState();
    s.food = null;
    queueTurn(s, 'up');
    queueTurn(s, 'left');
    const { x, y } = s.snake[0];
    step(s);
    assert.deepEqual(s.snake[0], { x, y: y - 1 });
    step(s);
    assert.deepEqual(s.snake[0], { x: x - 1, y: y - 1 });
});

test('eating grows the snake, scores and respawns food off the snake', () => {
    const s = createState({ rng: fixedRng });
    const head = s.snake[0];
    s.food = { x: head.x + 1, y: head.y };
    const result = step(s);
    assert.equal(result.ate, true);
    assert.equal(s.snake.length, 4);
    assert.equal(s.score, POINTS_PER_FOOD);
    assert.ok(s.food);
    assert.ok(!s.snake.some((c) => c.x === s.food.x && c.y === s.food.y));
});

test('hitting a wall ends the game', () => {
    const s = createState({ cols: 8, rows: 8 });
    s.food = null;
    let result = {};
    for (let i = 0; i < 10 && !result.dead; i++) result = step(s);
    assert.equal(result.dead, true);
    assert.equal(s.alive, false);
});

test('can reach the last row and column (old version never spawned food there)', () => {
    const s = createState({ cols: 4, rows: 4 });
    s.snake = [{ x: 0, y: 0 }];
    // fill everything except the bottom-right cell
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (!(x === 3 && y === 3) && !(x === 0 && y === 0)) s.snake.push({ x, y });
    assert.deepEqual(placeFood(s), { x: 3, y: 3 });
});

test('moving into the cell the tail is leaving is allowed', () => {
    const s = createState();
    s.food = null;
    // a 2x2 loop: head at (1,0), moving down, tail at (1,1) is about to move away
    s.snake = [{ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
    s.dir = 'down';
    const result = step(s);
    assert.notEqual(result.dead, true);
});

test('biting your own body ends the game', () => {
    const s = createState();
    s.food = null;
    s.snake = [{ x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }, { x: 1, y: 1 }, { x: 1, y: 0 }];
    s.dir = 'left';
    assert.equal(step(s).dead, true);
});
