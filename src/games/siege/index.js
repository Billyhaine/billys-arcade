import {
    W, H, COLS, ROWS, SPACING_X, INV_W, INV_H, PLAYER_Y, PLAYER_W, PLAYER_H, LIVES,
    SHIELD_CELL, SHIELD_COLS, SHIELD_ROWS, UFO_W, UFO_H, UFO_Y,
    createState, update, invaderPos, rowType, movePlayer,
} from './logic.js';

const ACCENT = '#ff2bd6';
const SHIP = '#7dffb0';
const INVADER_COLORS = [ACCENT, '#ff9be8', '#c08cff'];
const SHIELD = '#39ff14';
const SWIPE_NUDGE = 22; // px the ship moves per swipe segment

// Original 8x6 bitmaps, two frames per type, scaled 2x when drawn.
const SPRITES = [
    [
        ['...XX...', '..XXXX..', '.XXXXXX.', 'XX.XX.XX', 'X.X..X.X', '.X....X.'],
        ['...XX...', '..XXXX..', '.XXXXXX.', 'XX.XX.XX', '.XX..XX.', 'X......X'],
    ],
    [
        ['X......X', '.X....X.', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '.XX..XX.'],
        ['..X..X..', '.X....X.', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', 'X.XXXX.X'],
    ],
    [
        ['..XXXX..', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '.XX..XX.', 'XX....XX'],
        ['..XXXX..', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '..X..X..', '.X....X.'],
    ],
];

// A fixed scatter of faint stars (same every run, so no per-frame randomness).
const STARS = (() => {
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: 40 }, () => ({ x: next() * W, y: next() * (H - 40), s: next() < 0.2 ? 2 : 1 }));
})();

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function drawSprite(ctx, bitmap, x, y, color) {
    ctx.fillStyle = color;
    for (let r = 0; r < bitmap.length; r++) {
        for (let c = 0; c < bitmap[r].length; c++) {
            if (bitmap[r][c] === 'X') ctx.fillRect(x + c * 2, y + r * 2, 2, 2);
        }
    }
}

function drawShip(ctx, cx, y, scale = 1) {
    const w = PLAYER_W * scale;
    const h = PLAYER_H * scale;
    ctx.fillStyle = SHIP;
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx + w * 0.12, y + h * 0.35);
    ctx.lineTo(cx + w * 0.5, y + h * 0.6);
    ctx.lineTo(cx + w * 0.5, y + h);
    ctx.lineTo(cx - w * 0.5, y + h);
    ctx.lineTo(cx - w * 0.5, y + h * 0.6);
    ctx.lineTo(cx - w * 0.12, y + h * 0.35);
    ctx.closePath();
    ctx.fill();
}

export default {
    id: 'siege',
    title: 'Sky Siege',
    color: ACCENT,
    width: W,
    height: H,
    controls: { dpad: 'horizontal', a: 'Fire' },
    help: '← → move · Space fire (hold) · swipe to move, tap to fire',

    create(api) {
        let s;
        let fx; // short-lived bursts: { x, y, t, color }
        let ufoTone;
        let shownScore;

        const burst = (x, y, color, life = 0.35) => {
            if (!reducedMotion()) fx.push({ x, y, t: life, life, color });
        };

        function handle(events) {
            for (const e of events) {
                switch (e.type) {
                    case 'fire':
                        api.sfx.tone({ freq: 900, to: 300, dur: 0.09, vol: 0.05, type: 'square' });
                        break;
                    case 'march':
                        api.sfx.tone({ freq: [110, 98, 87, 82][s.stepCount++ % 4], dur: 0.07, vol: 0.06, type: 'square' });
                        break;
                    case 'invaderHit':
                        api.sfx.tone({ freq: 260, to: 70, dur: 0.12, vol: 0.07, type: 'sawtooth' });
                        burst(e.x, e.y, INVADER_COLORS[rowType(e.row)]);
                        break;
                    case 'ufoHit':
                        [880, 1175, 1568].forEach((freq, i) => api.sfx.tone({ freq, dur: 0.08, delay: i * 0.06, vol: 0.06 }));
                        burst(e.x, e.y, '#ffe600', 0.5);
                        break;
                    case 'bombShot':
                        api.sfx.tone({ freq: 500, to: 200, dur: 0.06, vol: 0.05 });
                        burst(e.x, e.y, '#fff', 0.2);
                        break;
                    case 'shieldHit':
                        api.sfx.tone({ freq: 120, to: 80, dur: 0.05, vol: 0.05, type: 'triangle' });
                        break;
                    case 'playerHit':
                        api.sfx.play('die');
                        burst(e.x, e.y, SHIP, 0.9);
                        break;
                    case 'wave':
                        [523, 659, 784, 1047].forEach((freq, i) => api.sfx.tone({ freq, dur: 0.1, delay: i * 0.07, vol: 0.06 }));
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
                s.stepCount = 0;
                fx = [];
                ufoTone = 0;
                shownScore = -1;
                api.setScore(0);
            },

            update(dt, input) {
                // swipes arrive as presses with no hold: nudge the ship one swipe segment
                for (const action of input.pressedList()) {
                    if ((action === 'left' || action === 'right') && !input.held(action)) {
                        movePlayer(s, action === 'left' ? -SWIPE_NUDGE : SWIPE_NUDGE);
                    }
                }
                const move = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0);
                const fire = input.held('a') || input.pressed('a'); // a tap on the board is a press with no hold

                handle(update(s, dt, { move, fire }));

                // warbling tone while the bonus ship is on screen
                if (s.ufo && s.freeze === 0) {
                    ufoTone -= dt;
                    if (ufoTone <= 0) {
                        ufoTone = 0.14;
                        api.sfx.tone({ freq: 720, to: 880, dur: 0.1, vol: 0.025, type: 'sine' });
                    }
                }
                for (const f of fx) f.t -= dt;
                fx = fx.filter((f) => f.t > 0);
            },

            render(ctx, time) {
                ctx.fillStyle = 'rgba(7, 2, 15, 0.5)'; // translucent: the starfield shows through
                ctx.fillRect(0, 0, W, H);

                ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                for (const star of STARS) ctx.fillRect(star.x, star.y, star.s, star.s);

                // shields
                ctx.fillStyle = SHIELD;
                for (const shield of s.shields) {
                    for (let r = 0; r < SHIELD_ROWS; r++) {
                        for (let c = 0; c < SHIELD_COLS; c++) {
                            if (shield.cells[r][c]) {
                                ctx.fillRect(shield.x + c * SHIELD_CELL, shield.y + r * SHIELD_CELL, SHIELD_CELL, SHIELD_CELL);
                            }
                        }
                    }
                }

                // invaders
                ctx.save();
                ctx.shadowBlur = 8;
                for (let r = 0; r < ROWS; r++) {
                    const type = rowType(r);
                    ctx.shadowColor = INVADER_COLORS[type];
                    for (let c = 0; c < COLS; c++) {
                        if (!s.alive[r][c]) continue;
                        const { x, y } = invaderPos(s, r, c);
                        drawSprite(ctx, SPRITES[type][s.frame], x, y, INVADER_COLORS[type]);
                    }
                }
                ctx.restore();

                // bonus ship
                if (s.ufo) {
                    ctx.fillStyle = '#ffe600';
                    ctx.beginPath();
                    ctx.ellipse(s.ufo.x + UFO_W / 2, UFO_Y + UFO_H * 0.65, UFO_W / 2, UFO_H * 0.35, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.beginPath();
                    ctx.ellipse(s.ufo.x + UFO_W / 2, UFO_Y + UFO_H * 0.4, UFO_W * 0.25, UFO_H * 0.4, 0, Math.PI, 0);
                    ctx.fill();
                }

                // ground line
                ctx.fillStyle = 'rgba(125, 255, 176, 0.5)';
                ctx.fillRect(0, PLAYER_Y + PLAYER_H + 6, W, 1);

                // player: hidden while exploding, blinking while invulnerable
                const blink = s.invuln > 0 && Math.floor(time * 12) % 2 === 0 && !reducedMotion();
                if (s.freeze === 0 && !s.over && !blink) {
                    ctx.save();
                    ctx.shadowColor = SHIP;
                    ctx.shadowBlur = 8;
                    drawShip(ctx, s.playerX, PLAYER_Y);
                    ctx.restore();
                }

                // shots
                if (s.bullet) {
                    ctx.fillStyle = '#fff';
                    ctx.fillRect(s.bullet.x - 1, s.bullet.y, 2, 8);
                }
                ctx.fillStyle = '#ffe600';
                for (const bomb of s.bombs) {
                    // zigzag by drawing two offset segments that swap with height
                    const flip = Math.floor(bomb.y / 4) % 2 === 0 ? -1 : 1;
                    ctx.fillRect(bomb.x - 2 + flip, bomb.y, 3, 5);
                    ctx.fillRect(bomb.x - 2 - flip, bomb.y + 5, 3, 5);
                }

                // bursts
                for (const f of fx) {
                    const p = 1 - f.t / f.life;
                    ctx.strokeStyle = f.color;
                    ctx.globalAlpha = 1 - p;
                    ctx.lineWidth = 2;
                    for (let i = 0; i < 8; i++) {
                        const a = (i / 8) * Math.PI * 2;
                        const r0 = 3 + p * 6;
                        const r1 = 6 + p * 16;
                        ctx.beginPath();
                        ctx.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0);
                        ctx.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
                        ctx.stroke();
                    }
                    ctx.globalAlpha = 1;
                }

                // HUD inside the canvas: lives bottom-left, wave bottom-right
                for (let i = 0; i < s.lives - (s.freeze > 0 || s.over ? 0 : 1); i++) {
                    drawShip(ctx, 18 + i * 22, H - 16, 0.55);
                }
                ctx.fillStyle = ACCENT;
                ctx.font = '10px "Press Start 2P", monospace';
                ctx.textAlign = 'right';
                ctx.textBaseline = 'alphabetic';
                ctx.fillText(`WAVE ${s.wave}`, W - 8, H - 8);
            },
        };
    },
};
