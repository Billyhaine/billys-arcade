import {
    COLS, ROWS, NEXT_COUNT,
    cellsOf, createState, peekNext, tryMove, tryRotate, ghostY,
    softDrop, hardDrop, holdPiece, advance,
} from './logic.js';

// Logical canvas (portrait): the board on the left, the side panel inside the canvas.
const CELL = 28;
const BX = 10; // board origin
const BY = 20;
const BW = COLS * CELL;
const BH = ROWS * CELL;
const PX = BX + BW + 16; // panel origin
const W = 400;
const H = 600;

const BG = 'rgba(7, 2, 15, 0.5)'; // translucent: the starfield shows through the board
const ACCENT = '#00e5ff';

// Original palette, one colour per piece.
const COLORS = {
    I: '#00e5ff',
    O: '#ffe600',
    T: '#b46bff',
    S: '#39ff14',
    Z: '#ff3b5c',
    J: '#4d7cff',
    L: '#ff9f1c',
};

// Held-key auto-repeat for left/right: delay, then repeat interval (seconds).
const DAS = 0.17;
const ARR = 0.05;
const FLASH_TIME = 0.28;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function drawCell(ctx, x, y, size, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
    // bevel: light top-left, dark bottom-right
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(x + 1, y + 1, size - 2, 3);
    ctx.fillRect(x + 1, y + 1, 3, size - 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(x + 1, y + size - 4, size - 2, 3);
    ctx.fillRect(x + size - 4, y + 1, 3, size - 2);
    ctx.globalAlpha = 1;
}

/** Draw a piece centred in a box (used by the next and hold panels). */
function drawMini(ctx, type, bx, by, bw, bh, alpha = 1) {
    const size = 15;
    const cells = cellsOf(type, 0);
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const w = (Math.max(...xs) - Math.min(...xs) + 1) * size;
    const h = (Math.max(...ys) - Math.min(...ys) + 1) * size;
    const ox = bx + (bw - w) / 2 - Math.min(...xs) * size;
    const oy = by + (bh - h) / 2 - Math.min(...ys) * size;
    for (const [x, y] of cells) drawCell(ctx, ox + x * size, oy + y * size, size, COLORS[type], alpha);
}

function panelBox(ctx, x, y, w, h, label) {
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = ACCENT;
    ctx.font = '10px "Press Start 2P", monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 16);
}

export default {
    id: 'blocks',
    title: 'Block Drop',
    color: ACCENT,
    width: W,
    height: H,
    controls: { dpad: true, a: 'Drop', b: 'Hold' },
    help: '← → move · ↑ rotate · ↓ soft drop · Space drop · X hold',

    create(api) {
        let s;
        let das;
        let flash;
        let lastUpdate;
        let shownScore;

        const sound = {
            move: () => api.sfx.tone({ freq: 300, dur: 0.02, vol: 0.03, type: 'square' }),
            rotate: () => api.sfx.tone({ freq: 480, to: 560, dur: 0.04, vol: 0.04, type: 'square' }),
            hold: () => api.sfx.tone({ freq: 360, to: 240, dur: 0.07, vol: 0.05 }),
            lock: () => api.sfx.tone({ freq: 140, to: 90, dur: 0.07, vol: 0.07, type: 'triangle' }),
            drop: () => api.sfx.tone({ freq: 200, to: 60, dur: 0.1, vol: 0.08, type: 'triangle' }),
            clear: (n) => {
                const notes = [523, 659, 784, 1047].slice(0, Math.max(2, n));
                notes.forEach((freq, i) => api.sfx.tone({ freq, dur: 0.1, delay: i * 0.05, vol: 0.06 }));
            },
            levelUp: () => [784, 988, 1175].forEach((freq, i) => api.sfx.tone({ freq, dur: 0.12, delay: 0.25 + i * 0.07, vol: 0.06 })),
            over: () => api.sfx.play('die'),
        };

        function sync() {
            if (s.score !== shownScore) {
                shownScore = s.score;
                api.setScore(s.score);
            }
        }

        function onLocked(result, hard) {
            if (!result) return;
            if (result.cleared) {
                sound.clear(result.cleared);
                if (result.leveledUp) sound.levelUp();
                if (!reducedMotion()) flash = { rows: result.clearedRows, t: FLASH_TIME };
            } else {
                (hard ? sound.drop : sound.lock)();
            }
            sync();
            if (result.over) {
                sound.over();
                api.gameOver(s.score);
            }
        }

        return {
            reset() {
                s = createState();
                das = { dir: 0, t: 0 };
                flash = null;
                lastUpdate = 0;
                shownScore = -1;
                sync();
            },

            update(dt, input) {
                // The host starts/resumes on the same key press (e.g. Space). If the game
                // hasn't been updating (ready, paused, game over), drop this step's presses
                // so that press doesn't also hard-drop the first piece.
                const now = performance.now();
                const fresh = now - lastUpdate > 150;
                lastUpdate = now;
                if (fresh) {
                    das = { dir: 0, t: 0 };
                    advance(s, 0);
                    return;
                }

                for (const action of input.pressedList()) {
                    if (action === 'left' || action === 'right') {
                        if (tryMove(s, action === 'left' ? -1 : 1)) sound.move();
                    } else if (action === 'up') {
                        if (tryRotate(s, 1)) sound.rotate();
                    } else if (action === 'down') {
                        // a swipe-down is a press with no hold: one step per swipe segment
                        if (!input.held('down') && softDrop(s)) sound.move();
                    } else if (action === 'a') {
                        const result = hardDrop(s);
                        onLocked(result.locked ? result : null, true);
                        if (s.over) return;
                    } else if (action === 'b') {
                        if (holdPiece(s)) sound.hold();
                        if (s.over) {
                            sound.over();
                            api.gameOver(s.score);
                            return;
                        }
                    }
                }

                // held left/right: wait DAS, then repeat every ARR
                const dir = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0);
                if (dir !== das.dir) {
                    das = { dir, t: 0 };
                } else if (dir !== 0) {
                    das.t += dt;
                    while (das.t >= DAS + ARR) {
                        das.t -= ARR;
                        if (tryMove(s, dir)) sound.move();
                    }
                }

                const result = advance(s, dt, { soft: input.held('down') });
                onLocked(result, false);
                sync();
                if (flash) {
                    flash.t -= dt;
                    if (flash.t <= 0) flash = null;
                }
            },

            render(ctx, time) {
                ctx.fillStyle = BG;
                ctx.fillRect(0, 0, W, H);

                // board background and grid
                ctx.fillStyle = 'rgba(0, 229, 255, 0.04)';
                ctx.fillRect(BX, BY, BW, BH);
                ctx.fillStyle = 'rgba(0, 229, 255, 0.10)';
                for (let x = 1; x < COLS; x++) ctx.fillRect(BX + x * CELL, BY, 1, BH);
                for (let y = 1; y < ROWS; y++) ctx.fillRect(BX, BY + y * CELL, BW, 1);

                // locked cells
                for (let y = 0; y < ROWS; y++) {
                    for (let x = 0; x < COLS; x++) {
                        const t = s.board[y][x];
                        if (t) drawCell(ctx, BX + x * CELL, BY + y * CELL, CELL, COLORS[t]);
                    }
                }

                if (!s.over) {
                    const { type, rot, x, y } = s.piece;
                    const cells = cellsOf(type, rot);

                    // ghost: outline where the piece will land
                    const gy = ghostY(s);
                    ctx.strokeStyle = COLORS[type];
                    ctx.globalAlpha = 0.55;
                    ctx.lineWidth = 2;
                    for (const [cx, cy] of cells) {
                        ctx.strokeRect(BX + (x + cx) * CELL + 3, BY + (gy + cy) * CELL + 3, CELL - 6, CELL - 6);
                    }
                    ctx.globalAlpha = 1;

                    // active piece
                    ctx.save();
                    ctx.shadowColor = COLORS[type];
                    ctx.shadowBlur = 10;
                    for (const [cx, cy] of cells) {
                        if (y + cy >= 0) drawCell(ctx, BX + (x + cx) * CELL, BY + (y + cy) * CELL, CELL, COLORS[type]);
                    }
                    ctx.restore();
                }

                // line-clear flash
                if (flash) {
                    ctx.fillStyle = `rgba(255, 255, 255, ${(flash.t / FLASH_TIME) * 0.8})`;
                    for (const row of flash.rows) ctx.fillRect(BX, BY + row * CELL, BW, CELL);
                }

                // board border
                ctx.strokeStyle = 'rgba(0, 229, 255, 0.6)';
                ctx.lineWidth = 2;
                ctx.strokeRect(BX - 1, BY - 1, BW + 2, BH + 2);

                // side panel: hold, next, level, lines
                const pw = W - PX - 10;
                panelBox(ctx, PX, BY + 16, pw, 64, 'HOLD');
                if (s.hold) drawMini(ctx, s.hold, PX, BY + 16, pw, 64, s.holdUsed ? 0.35 : 1);

                panelBox(ctx, PX, BY + 120, pw, 64 * NEXT_COUNT - 14, 'NEXT');
                peekNext(s).forEach((type, i) => drawMini(ctx, type, PX, BY + 120 + i * 50, pw, 50));

                ctx.fillStyle = ACCENT;
                ctx.font = '10px "Press Start 2P", monospace';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                ctx.fillText('LEVEL', PX, BY + 350);
                ctx.fillText('LINES', PX, BY + 430);
                ctx.fillStyle = '#fff';
                ctx.font = '16px "Press Start 2P", monospace';
                ctx.fillText(String(s.level), PX, BY + 370);
                ctx.fillText(String(s.lines), PX, BY + 450);
            },
        };
    },
};
