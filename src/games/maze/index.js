import {
    COLS, ROWS, MAP, START, LIVES, DIRS,
    createState, update, entityPos, mode,
} from './logic.js';

const T = 16; // tile size in logical px
const OY = 24; // room above the maze for the status line
const W = COLS * T;
const H = ROWS * T + OY + 24;
const ACCENT = '#ffe600';
const WALL = '#3a6bff';
const GATE = '#ff9be8';
const HUNTER_COLORS = { ember: '#ff3b5c', lance: '#ff9f1c', vice: '#39ff14', wisp: '#b46bff' };
const WANT_HOLD = 0.7; // a tapped or swiped turn stays buffered this long (seconds)
const FONT = '"Press Start 2P", monospace';
const ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const isWall = (x, y) => y >= 0 && y < ROWS && x >= 0 && x < COLS && MAP[y][x] === '#';

// Build the wall artwork once: filled blocks plus neon edges wherever a wall meets a corridor.
function buildWalls() {
    const fill = new Path2D();
    const edges = new Path2D();
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            if (!isWall(x, y)) continue;
            fill.rect(x * T, OY + y * T, T, T);
            const open = (nx, ny) => ny >= 0 && ny < ROWS && nx >= 0 && nx < COLS && !isWall(nx, ny);
            const x0 = x * T;
            const y0 = OY + y * T;
            if (open(x, y - 1)) (edges.moveTo(x0, y0 + 0.5), edges.lineTo(x0 + T, y0 + 0.5));
            if (open(x, y + 1)) (edges.moveTo(x0, y0 + T - 0.5), edges.lineTo(x0 + T, y0 + T - 0.5));
            if (open(x - 1, y)) (edges.moveTo(x0 + 0.5, y0), edges.lineTo(x0 + 0.5, y0 + T));
            if (open(x + 1, y)) (edges.moveTo(x0 + T - 0.5, y0), edges.lineTo(x0 + T - 0.5, y0 + T));
        }
    }
    return { fill, edges };
}

const centre = (e) => {
    const p = entityPos(e);
    return { x: (p.x + 0.5) * T, y: OY + (p.y + 0.5) * T };
};

function drawHunter(ctx, h, s, time, still) {
    const { x, y } = centre(h);
    const dir = DIRS[h.dir ?? 'left'];
    const eyesOnly = h.state === 'eyes' || h.state === 'entering';
    const scared = h.state === 'frightened';
    const flash = scared && s.frightTimer < 2 && Math.floor(time * 6) % 2 === 0 && !reducedMotion();

    ctx.save();
    ctx.translate(x, y);
    if (!eyesOnly) {
        const body = scared ? (flash ? '#ffffff' : '#2b3dff') : HUNTER_COLORS[h.id];
        ctx.shadowColor = body;
        ctx.shadowBlur = 8;
        ctx.fillStyle = body;
        // hexagonal drone with an antenna whose tip blinks while it moves
        ctx.beginPath();
        ctx.moveTo(-3, -6.5);
        ctx.lineTo(3, -6.5);
        ctx.lineTo(7, 0);
        ctx.lineTo(3, 6.5);
        ctx.lineTo(-3, 6.5);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = body;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(0, -9);
        ctx.stroke();
        const lit = still || reducedMotion() || Math.floor(time * 8) % 2 === 0;
        ctx.fillStyle = lit ? '#fff' : body;
        ctx.fillRect(-1, -10.5, 2, 2);
        ctx.shadowBlur = 0;
    }
    // visor: one wide dark slot with a glowing pupil that looks where the drone is heading
    ctx.fillStyle = '#10103a';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-5, -3.5, 10, 4.5, 2) : ctx.rect(-5, -3.5, 10, 4.5);
    ctx.fill();
    if (scared) {
        ctx.strokeStyle = flash ? '#2b3dff' : '#ffd6d6';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const cx of [-2.3, 2.3]) {
            ctx.moveTo(cx - 1.2, -2.8);
            ctx.lineTo(cx + 1.2, -0.2);
            ctx.moveTo(cx + 1.2, -2.8);
            ctx.lineTo(cx - 1.2, -0.2);
        }
        ctx.stroke();
    } else {
        ctx.fillStyle = '#fff';
        ctx.shadowColor = '#fff';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.arc(dir.x * 2.8, -1.2 + dir.y * 0.8, 1.5, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function drawPlayer(ctx, s, time) {
    const p = s.player;
    const { x, y } = centre(p);
    const r = T * 0.42;
    let mouth;
    if (s.phase === 'dying') {
        mouth = Math.PI * (1 - s.timer / 1.4); // opens all the way, until nothing is left
        if (mouth >= Math.PI - 0.02) return;
    } else {
        const moving = p.dir && s.phase === 'play';
        mouth = moving && !reducedMotion() ? 0.06 + 0.34 * Math.abs(Math.sin(time * 14)) : 0.22;
    }
    const a0 = s.phase === 'dying' ? -Math.PI / 2 : ANGLE[p.last];
    ctx.save();
    ctx.shadowColor = ACCENT;
    ctx.shadowBlur = 8;
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r, a0 + mouth, a0 + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();
    if (s.phase !== 'dying') {
        // a small eye, so the chomper is its own character
        const up = ANGLE[p.last] === Math.PI ? 1 : -1; // keep the eye on the upper side when facing left
        ctx.fillStyle = '#07020f';
        ctx.beginPath();
        ctx.arc(x + Math.cos(a0 - 1.1 * up) * r * 0.5, y + Math.sin(a0 - 1.1 * up) * r * 0.5, 1.4, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function drawGem(ctx, cx, cy, size) {
    ctx.save();
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - size);
    ctx.lineTo(cx + size * 0.8, cy);
    ctx.lineTo(cx, cy + size);
    ctx.lineTo(cx - size * 0.8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d6fbff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - size);
    ctx.lineTo(cx + size * 0.8, cy);
    ctx.lineTo(cx, cy - size * 0.1);
    ctx.lineTo(cx - size * 0.8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

export default {
    id: 'maze',
    title: 'Maze Chase',
    color: ACCENT,
    width: W,
    height: H,
    controls: { dpad: true },
    help: 'Arrows / WASD or swipe to steer. Eat every pellet, dodge the hunters.',

    create(api) {
        const walls = buildWalls();
        let s;
        let want;
        let wantAge;
        let fx; // floating score text: { x, y, text, t }
        let wakaFlip;
        let shownScore;

        const pop = (x, y, text, color) => fx.push({ x: (x + 0.5) * T, y: OY + (y + 0.5) * T, text, color, t: 1 });
        const notes = (freqs, gap = 0.07, vol = 0.06) =>
            freqs.forEach((freq, i) => api.sfx.tone({ freq, dur: gap * 1.4, delay: i * gap, vol }));

        function handle(events) {
            for (const e of events) {
                switch (e.type) {
                    case 'pellet':
                        wakaFlip = !wakaFlip;
                        api.sfx.tone({ freq: wakaFlip ? 330 : 440, dur: 0.045, vol: 0.04, type: 'square' });
                        break;
                    case 'power':
                        api.sfx.tone({ freq: 220, to: 660, dur: 0.18, vol: 0.06, type: 'sawtooth' });
                        break;
                    case 'eatHunter':
                        notes([392, 523, 659, 784], 0.04);
                        pop(e.x, e.y, String(e.points), '#00e5ff');
                        break;
                    case 'fruit':
                        notes([880, 1175, 1568], 0.06);
                        pop(START.x, START.y, String(e.points), '#00e5ff');
                        break;
                    case 'death':
                        [520, 440, 360, 290, 230, 170, 120].forEach((freq, i) =>
                            api.sfx.tone({ freq, dur: 0.14, delay: i * 0.14, vol: 0.06, type: 'triangle' }));
                        break;
                    case 'levelClear':
                        notes([523, 659, 784, 1047, 1319], 0.08);
                        break;
                    case 'frightEnd':
                        api.sfx.tone({ freq: 300, dur: 0.05, vol: 0.03 });
                        break;
                    case 'over':
                        api.gameOver(s.score);
                        break;
                }
            }
            if (s.score !== shownScore) {
                shownScore = s.score;
                api.setScore(s.score);
            }
        }

        return {
            reset() {
                s = createState();
                want = null;
                wantAge = 0;
                fx = [];
                wakaFlip = false;
                shownScore = -1;
                api.setScore(0);
            },

            update(dt, input) {
                // A turn can be tapped or swiped slightly early: keep it buffered for a moment.
                for (const action of input.pressedList()) {
                    if (action in DIRS) {
                        want = action;
                        wantAge = 0;
                    }
                }
                if (!want) want = Object.keys(DIRS).find((d) => input.held(d)) ?? null;
                if (want && input.held(want)) wantAge = 0;
                else if ((wantAge += dt) > WANT_HOLD) want = null;

                handle(update(s, dt, { dir: want }));
                for (const f of fx) f.t -= dt;
                fx = fx.filter((f) => f.t > 0);
            },

            render(ctx, time) {
                ctx.fillStyle = 'rgba(7, 2, 15, 0.5)'; // translucent: the starfield shows through
                ctx.fillRect(0, 0, W, H);

                // walls (flash white/blue when the level is cleared)
                const flashing = s.phase === 'clear' && Math.floor(time * 6) % 2 === 0 && !reducedMotion();
                ctx.fillStyle = 'rgba(58, 107, 255, 0.14)';
                ctx.fill(walls.fill);
                ctx.save();
                ctx.strokeStyle = flashing ? '#ffffff' : WALL;
                ctx.shadowColor = flashing ? '#ffffff' : WALL;
                ctx.shadowBlur = 6;
                ctx.lineWidth = 1.5;
                ctx.stroke(walls.edges);
                ctx.restore();

                // house gate
                ctx.fillStyle = GATE;
                ctx.fillRect(10 * T + 1, OY + 8 * T + T / 2 - 1, T - 2, 2);

                // pellets
                const pulse = reducedMotion() ? 1 : 0.75 + 0.25 * Math.sin(time * 8);
                for (let y = 0; y < ROWS; y++) {
                    for (let x = 0; x < COLS; x++) {
                        const cell = s.pellets[y][x];
                        if (!cell) continue;
                        ctx.fillStyle = cell === 2 ? '#fff' : '#ffd9a8';
                        ctx.beginPath();
                        ctx.arc((x + 0.5) * T, OY + (y + 0.5) * T, cell === 2 ? 4.5 * pulse : 1.6, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                if (s.fruit) drawGem(ctx, (START.x + 0.5) * T, OY + (START.y + 0.5) * T, 5.5);

                if (s.phase !== 'dying') {
                    for (const h of s.hunters) drawHunter(ctx, h, s, time, s.phase !== 'play' || h.state === 'house');
                }
                drawPlayer(ctx, s, time);

                // floating scores
                ctx.font = `7px ${FONT}`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                for (const f of fx) {
                    ctx.globalAlpha = Math.min(1, f.t * 2);
                    ctx.fillStyle = f.color;
                    ctx.fillText(f.text, f.x, f.y - (1 - f.t) * 10);
                }
                ctx.globalAlpha = 1;

                // status line: level on the left, READY in the middle
                ctx.font = `8px ${FONT}`;
                ctx.textBaseline = 'middle';
                ctx.textAlign = 'left';
                ctx.fillStyle = '#9aa';
                ctx.fillText(`LEVEL ${s.level}`, 6, OY / 2);
                if (s.phase === 'ready') {
                    ctx.textAlign = 'center';
                    ctx.fillStyle = ACCENT;
                    ctx.fillText('READY!', W / 2 + 20, OY / 2);
                } else if (s.phase === 'play') {
                    ctx.textAlign = 'right';
                    ctx.fillStyle = mode(s) === 'chase' ? '#ff3b5c' : '#6f7aa8';
                    ctx.fillText(mode(s).toUpperCase(), W - 6, OY / 2);
                }

                // lives along the bottom
                const spare = s.lives - (s.phase === 'dying' ? 0 : 1);
                for (let i = 0; i < Math.min(spare, LIVES + 3); i++) {
                    const cx = 14 + i * 20;
                    const cy = OY + ROWS * T + 12;
                    ctx.fillStyle = ACCENT;
                    ctx.beginPath();
                    ctx.moveTo(cx, cy);
                    ctx.arc(cx, cy, 6, Math.PI + 0.35, Math.PI - 0.35);
                    ctx.closePath();
                    ctx.fill();
                }
            },
        };
    },
};
