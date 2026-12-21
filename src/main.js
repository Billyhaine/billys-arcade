/**
 * Arcade shell: the game-selection menu, hash routing (#/play/<id>), and the
 * "host" that runs one game at a time (start screen, pause, game over, scores).
 *
 * Games never touch the DOM. They get a canvas to draw on, an input object,
 * and the small `api` below. See CLAUDE.md for the full game contract.
 */
import { GAMES } from './games/registry.js';
import { createLoop } from './engine/loop.js';
import { createScreen } from './engine/screen.js';
import { createInput } from './engine/input.js';
import { sfx } from './engine/audio.js';
import { getBestScore, submitScore } from './engine/storage.js';

const $ = (id) => document.getElementById(id);
const els = {
    menu: $('menu'),
    gameList: $('game-list'),
    menuSound: $('menu-sound'),
    play: $('play'),
    stage: $('stage'),
    overlay: $('overlay'),
    score: $('hud-score'),
    best: $('hud-best'),
    back: $('hud-back'),
    pause: $('hud-pause'),
    hudSound: $('hud-sound'),
    controls: $('touch-controls'),
    btnA: $('btn-a'),
    btnB: $('btn-b'),
};

const input = createInput();
input.bindSwipe(els.stage);
input.bindButtons(els.controls);

const pad = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');

// Audio can only start after a user gesture.
const unlockAudio = () => sfx.unlock();
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

/* ---------------------------------------------------------------- sound */

function renderSoundButtons() {
    const label = sfx.muted ? 'Sound off' : 'Sound on';
    els.menuSound.textContent = label;
    els.hudSound.textContent = sfx.muted ? 'Snd off' : 'Snd on';
    els.menuSound.setAttribute('aria-pressed', String(!sfx.muted));
    els.hudSound.setAttribute('aria-pressed', String(!sfx.muted));
}
const toggleSound = () => {
    sfx.setMuted(!sfx.muted);
    renderSoundButtons();
    sfx.play('select');
};
els.menuSound.addEventListener('click', toggleSound);
els.hudSound.addEventListener('click', toggleSound);
renderSoundButtons();

/* ----------------------------------------------------------------- menu */

const ICONS = {
    snake: '<path d="M3 13h6V9h6V5h6v4h-4v4h-6v4H3z"/><rect x="19" y="13" width="3" height="3"/>',
    blocks: '<path d="M4 16h4v4H4zM8 16h4v4H8zM8 12h4v4H8zM12 16h4v4h-4zM14 6h4v4h-4zM18 6h4v4h-4zM18 2h4v4h-4z"/>',
    siege: '<path d="M11 15h2v-3h2v3h3v3h3v3H3v-3h3v-3h3v-3h2zM5 3h3v3H5zM16 3h3v3h-3zM10 6h4v3h-4z"/>',
    maze: '<path d="M2 2h20v2H4v16h7v2H2zM8 8h8v2h-6v4H8zM13 20h9V8h-2v10h-7z"/><circle cx="17" cy="5.8" r="1.2"/>',
};

function buildMenu() {
    els.gameList.innerHTML = '';
    for (const game of GAMES) {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'game-tile';
        btn.dataset.game = game.id;
        btn.style.setProperty('--accent', game.color);
        const locked = game.status !== 'ready';
        if (locked) btn.setAttribute('aria-disabled', 'true');
        btn.innerHTML = `
            <svg class="game-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[game.id] ?? ''}</svg>
            <span class="game-name"></span>
            <span class="game-tagline"></span>
            <span class="game-meta"></span>`;
        btn.querySelector('.game-name').textContent = game.title;
        btn.querySelector('.game-tagline').textContent = game.tagline;
        btn.addEventListener('click', () => {
            if (locked) {
                sfx.play('denied');
                btn.classList.remove('shake');
                void btn.offsetWidth; // restart the animation
                btn.classList.add('shake');
                return;
            }
            sfx.play('select');
            location.hash = `#/play/${game.id}`;
        });
        li.appendChild(btn);
        els.gameList.appendChild(li);
    }
}

function refreshMenuScores() {
    els.gameList.querySelectorAll('.game-tile').forEach((tile) => {
        const game = GAMES.find((g) => g.id === tile.dataset.game);
        const meta = tile.querySelector('.game-meta');
        meta.textContent = game.status === 'ready' ? `Best ${pad(getBestScore(game.id))}` : 'Coming soon';
    });
}

// Arrow-key navigation between tiles, so the menu works like a cabinet.
els.gameList.addEventListener('keydown', (e) => {
    const tiles = [...els.gameList.querySelectorAll('.game-tile')];
    const i = tiles.indexOf(document.activeElement);
    if (i < 0) return;
    const columns = Math.max(1, Math.round(els.gameList.clientWidth / tiles[0].offsetWidth));
    const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = tiles[Math.min(tiles.length - 1, Math.max(0, i + moves[e.key]))];
    if (next !== tiles[i]) {
        next.focus();
        sfx.tone({ freq: 520, dur: 0.03, vol: 0.03 });
    }
});

let lastGameId = null;

function showMenu() {
    closeSession();
    els.play.hidden = true;
    els.menu.hidden = false;
    refreshMenuScores();
    const focusTarget =
        els.gameList.querySelector(`[data-game="${lastGameId}"]`) ?? els.gameList.querySelector('.game-tile');
    focusTarget?.focus({ preventScroll: true });
}

/* -------------------------------------------------------------- routing */

let routeToken = 0;

async function route() {
    const token = ++routeToken;
    const match = location.hash.match(/^#\/play\/([\w-]+)$/);
    const entry = match && GAMES.find((g) => g.id === match[1] && g.status === 'ready');
    if (!entry) {
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
        showMenu();
        return;
    }
    const definition = (await entry.load()).default;
    if (token !== routeToken) return; // the user navigated away while it loaded
    lastGameId = entry.id;
    openSession(definition);
}

window.addEventListener('hashchange', route);

/* ------------------------------------------------------- running a game */

let session = null;

function closeSession() {
    if (!session) return;
    session.destroy();
    session = null;
}

function openSession(def) {
    closeSession();
    els.menu.hidden = true;
    els.play.hidden = false;
    session = createSession(def);
}

function createSession(def) {
    const screen = createScreen(els.stage, def.width, def.height);
    let state = 'ready'; // ready | playing | paused | over
    let acceptRestartAt = 0;

    document.documentElement.style.setProperty('--accent', def.color);
    document.title = `${def.title} · Billy's Arcade`;
    els.best.textContent = pad(getBestScore(def.id));

    // Touch controls: show only what this game uses.
    const controls = def.controls ?? {};
    els.controls.classList.toggle('no-dpad', !controls.dpad);
    els.controls.classList.toggle('dpad-h', controls.dpad === 'horizontal'); // left/right only
    els.btnA.hidden = !controls.a;
    els.btnB.hidden = !controls.b;
    els.btnA.textContent = controls.a ?? 'A';
    els.btnB.textContent = controls.b ?? 'B';
    els.controls.classList.toggle('no-face', !controls.a && !controls.b);

    const api = {
        sfx,
        setScore(n) {
            els.score.textContent = pad(n);
        },
        gameOver(score, { won = false } = {}) {
            if (state !== 'playing') return;
            finish(score, won);
        },
    };

    const game = def.create(api);
    game.reset();
    input.enable();

    function overlay(html) {
        els.overlay.innerHTML = html;
        els.overlay.hidden = !html;
        els.overlay.querySelector('[data-cmd]')?.focus({ preventScroll: true });
    }

    function start() {
        if (state === 'over') game.reset();
        state = 'playing';
        overlay('');
        sfx.play('start');
    }

    function pause() {
        if (state !== 'playing') return;
        state = 'paused';
        sfx.play('pause');
        overlay(`
            <h2 class="arcade-banner overlay-title">Paused</h2>
            <div class="overlay-actions">
                <button type="button" class="arcade-button" data-cmd="resume">Resume</button>
                <button type="button" class="arcade-button ghost" data-cmd="menu">Quit</button>
            </div>`);
    }

    function resume() {
        if (state !== 'paused') return;
        state = 'playing';
        overlay('');
        sfx.play('pause');
    }

    function finish(score, won) {
        state = 'over';
        acceptRestartAt = performance.now() + 700;
        const rank = submitScore(def.id, score);
        els.best.textContent = pad(getBestScore(def.id));
        if (rank === 0) setTimeout(() => sfx.play('highscore'), 450);
        overlay(`
            <h2 class="arcade-banner overlay-title ${won ? '' : 'game-over'}">${won ? 'You win' : 'Game over'}</h2>
            <p class="overlay-score">${pad(score)}</p>
            ${rank === 0 ? '<p class="new-best blink">New high score</p>' : ''}
            <div class="overlay-actions">
                <button type="button" class="arcade-button" data-cmd="start">Play again</button>
                <button type="button" class="arcade-button ghost" data-cmd="menu">Menu</button>
            </div>`);
    }

    overlay(`
        <h2 class="arcade-banner overlay-title">${def.title}</h2>
        <p class="overlay-help">${def.help ?? ''}</p>
        <button type="button" class="arcade-button blink-soft" data-cmd="start">Press start</button>`);

    const onOverlayClick = (e) => {
        const cmd = e.target.closest('[data-cmd]')?.dataset.cmd;
        if (cmd === 'start') start();
        else if (cmd === 'resume') resume();
        else if (cmd === 'menu') location.hash = '';
    };
    // Keep taps on the overlay from also counting as swipes/taps in the game.
    const stopPointer = (e) => e.stopPropagation();
    els.overlay.addEventListener('click', onOverlayClick);
    els.overlay.addEventListener('pointerdown', stopPointer);

    const onPauseClick = () => (state === 'paused' ? resume() : pause());
    const onBackClick = () => (location.hash = '');
    els.pause.addEventListener('click', onPauseClick);
    els.back.addEventListener('click', onBackClick);

    // Pause when the player switches tab or app.
    const onVisibility = () => document.hidden && pause();
    const onBlur = () => pause();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);

    const loop = createLoop({
        update(dt) {
            if (input.pressed('pause')) {
                if (state === 'playing') pause();
                else if (state === 'paused') resume();
            } else if (state === 'paused' && input.pressed('a')) {
                resume();
            } else if (state === 'ready' && ['a', 'up', 'down', 'left', 'right'].some(input.pressed)) {
                start();
            } else if (state === 'over' && input.pressed('a') && performance.now() > acceptRestartAt) {
                start();
            }
            if (state === 'playing') game.update(dt, input);
            input.endStep();
        },
        render() {
            screen.begin();
            game.render(screen.ctx, performance.now() / 1000);
        },
    });
    loop.start();

    return {
        destroy() {
            loop.stop();
            input.disable();
            screen.destroy();
            overlay('');
            els.overlay.removeEventListener('click', onOverlayClick);
            els.overlay.removeEventListener('pointerdown', stopPointer);
            els.pause.removeEventListener('click', onPauseClick);
            els.back.removeEventListener('click', onBackClick);
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('blur', onBlur);
            document.documentElement.style.removeProperty('--accent');
            document.title = "Billy's Arcade";
            els.score.textContent = pad(0);
        },
    };
}

/* ----------------------------------------------------------------- boot */

buildMenu();
route();
