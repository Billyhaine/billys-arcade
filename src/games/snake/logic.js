/**
 * Snake rules as pure functions over a plain state object: no DOM or canvas,
 * so they can be unit tested in Node (see tests/snake.test.js).
 */
export const DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
};

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
const MAX_QUEUED_TURNS = 2;
export const POINTS_PER_FOOD = 10;

const same = (a, b) => a.x === b.x && a.y === b.y;

export function createState({ cols = 20, rows = 20, rng = Math.random } = {}) {
    const y = Math.floor(rows / 2);
    const state = {
        cols,
        rows,
        rng,
        snake: [
            { x: 5, y },
            { x: 4, y },
            { x: 3, y },
        ],
        dir: 'right',
        queue: [],
        food: null,
        score: 0,
        eaten: 0,
        alive: true,
        won: false,
    };
    state.food = placeFood(state);
    return state;
}

/**
 * Queues a turn for upcoming steps. Turns are queued (rather than applied
 * straight away) so two quick presses between steps, e.g. up then left, both
 * happen instead of the second overwriting the first. Reversing into
 * yourself and repeating the current direction are ignored.
 */
export function queueTurn(state, dir) {
    if (!DIRS[dir]) return false;
    const last = state.queue.at(-1) ?? state.dir;
    if (dir === last || dir === OPPOSITE[last]) return false;
    if (state.queue.length >= MAX_QUEUED_TURNS) return false;
    state.queue.push(dir);
    return true;
}

/** Picks a random empty cell, or null if the board is full. */
export function placeFood(state) {
    const free = [];
    for (let y = 0; y < state.rows; y++) {
        for (let x = 0; x < state.cols; x++) {
            if (!state.snake.some((s) => s.x === x && s.y === y)) free.push({ x, y });
        }
    }
    if (free.length === 0) return null;
    return free[Math.floor(state.rng() * free.length)];
}

/**
 * Advances the game by one move.
 * @returns {{ ate?: boolean, dead?: boolean, won?: boolean }}
 */
export function step(state) {
    if (!state.alive) return { dead: true };
    if (state.queue.length) state.dir = state.queue.shift();

    const d = DIRS[state.dir];
    const head = { x: state.snake[0].x + d.x, y: state.snake[0].y + d.y };

    const outOfBounds = head.x < 0 || head.y < 0 || head.x >= state.cols || head.y >= state.rows;
    const ate = !!state.food && same(head, state.food);
    // the tail moves out of the way this step unless the snake is growing
    const body = ate ? state.snake : state.snake.slice(0, -1);
    if (outOfBounds || body.some((s) => same(s, head))) {
        state.alive = false;
        return { dead: true };
    }

    state.snake.unshift(head);
    if (!ate) {
        state.snake.pop();
        return {};
    }

    state.score += POINTS_PER_FOOD;
    state.eaten += 1;
    state.food = placeFood(state);
    if (!state.food) {
        state.alive = false;
        state.won = true;
        return { ate: true, won: true };
    }
    return { ate: true };
}

/** Seconds between moves: starts relaxed and speeds up as the snake eats. */
export function moveInterval(state) {
    return Math.max(0.065, 0.15 - state.eaten * 0.003);
}
