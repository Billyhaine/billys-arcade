import { createState, queueTurn, step, moveInterval } from './logic.js';

const COLS = 20;
const ROWS = 20;
const CELL = 16;
const W = COLS * CELL;
const H = ROWS * CELL;

const GREEN = '#39ff14';
const HEAD = '#d4ffb8';
const FOOD = '#ff2bd6';

function cellRect(ctx, x, y, inset, radius) {
    const px = x * CELL + inset;
    const py = y * CELL + inset;
    const size = CELL - inset * 2;
    if (ctx.roundRect) ctx.roundRect(px, py, size, size, radius);
    else ctx.rect(px, py, size, size);
}

export default {
    id: 'snake',
    title: 'Snake',
    color: GREEN,
    width: W,
    height: H,
    controls: { dpad: true },
    help: 'Arrows / WASD or swipe to steer',

    create(api) {
        let state;
        let acc;
        let deathFlash = 0;

        return {
            reset() {
                state = createState({ cols: COLS, rows: ROWS });
                acc = 0;
                deathFlash = 0;
                api.setScore(0);
            },

            update(dt, input) {
                for (const action of input.pressedList()) queueTurn(state, action);

                acc += dt;
                let interval = moveInterval(state);
                while (acc >= interval) {
                    acc -= interval;
                    const result = step(state);
                    if (result.ate) {
                        api.sfx.play('eat');
                        api.setScore(state.score);
                        interval = moveInterval(state);
                    }
                    if (result.dead || result.won) {
                        deathFlash = result.won ? 0 : 1;
                        if (!result.won) api.sfx.play('die');
                        api.gameOver(state.score, { won: result.won });
                        return;
                    }
                }
            },

            render(ctx, time) {
                ctx.fillStyle = 'rgba(7, 2, 15, 0.5)'; // translucent: the starfield shows through
                ctx.fillRect(0, 0, W, H);

                // faint dot grid
                ctx.fillStyle = 'rgba(57, 255, 20, 0.09)';
                for (let y = 0; y < ROWS; y++) {
                    for (let x = 0; x < COLS; x++) {
                        ctx.fillRect(x * CELL + CELL / 2 - 1, y * CELL + CELL / 2 - 1, 2, 2);
                    }
                }

                // food: pulsing diamond
                if (state.food) {
                    const cx = state.food.x * CELL + CELL / 2;
                    const cy = state.food.y * CELL + CELL / 2;
                    const r = 5 + Math.sin(time * 7) * 1.2;
                    ctx.save();
                    ctx.shadowColor = FOOD;
                    ctx.shadowBlur = 12;
                    ctx.fillStyle = FOOD;
                    ctx.beginPath();
                    ctx.moveTo(cx, cy - r);
                    ctx.lineTo(cx + r, cy);
                    ctx.lineTo(cx, cy + r);
                    ctx.lineTo(cx - r, cy);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                }

                // body (one path so the glow is drawn once)
                ctx.save();
                ctx.shadowColor = GREEN;
                ctx.shadowBlur = 10;
                ctx.fillStyle = state.alive || state.won ? GREEN : '#1f8a0b';
                ctx.beginPath();
                state.snake.slice(1).forEach((s) => cellRect(ctx, s.x, s.y, 1.5, 4));
                ctx.fill();

                // head
                const head = state.snake[0];
                ctx.fillStyle = HEAD;
                ctx.beginPath();
                cellRect(ctx, head.x, head.y, 0.5, 5);
                ctx.fill();
                ctx.restore();

                // eyes, looking where the snake is heading
                const look = { up: [0, -2], down: [0, 2], left: [-2, 0], right: [2, 0] }[state.dir];
                const side = state.dir === 'up' || state.dir === 'down' ? [[-3, 0], [3, 0]] : [[0, -3], [0, 3]];
                ctx.fillStyle = '#07020f';
                for (const [ox, oy] of side) {
                    ctx.fillRect(head.x * CELL + CELL / 2 + ox + look[0] - 1, head.y * CELL + CELL / 2 + oy + look[1] - 1, 2.5, 2.5);
                }

                // border
                ctx.strokeStyle = 'rgba(57, 255, 20, 0.55)';
                ctx.lineWidth = 1;
                ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

                // red flash on death
                if (deathFlash > 0) {
                    ctx.fillStyle = `rgba(255, 30, 60, ${deathFlash * 0.35})`;
                    ctx.fillRect(0, 0, W, H);
                    deathFlash = Math.max(0, deathFlash - 0.04);
                }
            },
        };
    },
};
