import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    TIMER_CHOICES, createTimer, isEnabled, remaining, tick, canExtend, extend, formatClock,
} from '../src/engine/timer.js';

const run = (t, seconds, playing = true) => {
    const events = [];
    for (let i = 0; i < Math.round(seconds * 60); i++) events.push(tick(t, 1 / 60, playing));
    return events.filter(Boolean);
};

test('choices are 5 to 30 minutes, or off', () => {
    assert.deepEqual(TIMER_CHOICES, [0, 5, 10, 15, 20, 30]);
    assert.equal(isEnabled(createTimer(0)), false);
    assert.equal(isEnabled(createTimer(5)), true);
});

test('the clock does not start until play starts', () => {
    const t = createTimer(5);
    run(t, 10, false);
    assert.equal(t.started, false);
    assert.equal(remaining(t), 300);
    run(t, 10, true);
    assert.equal(t.started, true);
    assert.ok(Math.abs(remaining(t) - 290) < 0.01);
});

test('it only counts while playing (paused or backgrounded time is free)', () => {
    const t = createTimer(5);
    run(t, 5, true);
    run(t, 60, false);
    run(t, 5, true);
    assert.ok(Math.abs(t.played - 10) < 0.01);
});

test('a disabled timer never counts or expires', () => {
    const t = createTimer(0);
    assert.deepEqual(run(t, 100), []);
    assert.equal(t.expired, false);
});

test('it expires exactly once, at the limit', () => {
    const t = createTimer(5);
    t.played = 299;
    const events = run(t, 3);
    assert.deepEqual(events, ['expired']);
    assert.equal(t.expired, true);
    assert.equal(remaining(t), 0);
    assert.deepEqual(run(t, 5), []); // stays stopped
    assert.equal(t.played, 300);
});

test('one five-minute extension, only after expiry', () => {
    const t = createTimer(10);
    assert.equal(canExtend(t), false);
    assert.equal(extend(t), false); // not expired yet
    t.played = 599.99;
    run(t, 0.1);
    assert.equal(canExtend(t), true);
    assert.equal(extend(t), true);
    assert.equal(t.expired, false);
    assert.ok(Math.abs(remaining(t) - 300) < 0.01);
    t.played = t.limit - 0.01;
    assert.deepEqual(run(t, 0.1), ['expired']);
    assert.equal(canExtend(t), false); // used up
    assert.equal(extend(t), false);
});

test('clock text is m:ss and rounds up', () => {
    assert.equal(formatClock(300), '5:00');
    assert.equal(formatClock(61), '1:01');
    assert.equal(formatClock(59.2), '1:00');
    assert.equal(formatClock(0.4), '0:01');
    assert.equal(formatClock(0), '0:00');
    assert.equal(formatClock(-3), '0:00');
});
