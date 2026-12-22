/**
 * Optional browser smoke test. Needs Playwright with Chromium installed
 * (not a project dependency) and a local server running:
 *
 *   npm start                       # serves on http://localhost:8000
 *   node tests/smoke.browser.mjs [outDir]
 *
 * Loads the menu and Snake at desktop and phone sizes, plays briefly, checks
 * for console errors and saves screenshots to outDir (default: ./screenshots).
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = process.env.ARCADE_URL ?? 'http://localhost:8000/';
const OUT = process.argv[2] ?? 'screenshots';
mkdirSync(OUT, { recursive: true });

const errors = [];
const browser = await chromium.launch();

async function run(name, contextOptions, play) {
    const context = await browser.newContext(contextOptions);
    const page = await context.newPage();
    page.on('console', (m) => {
        if (m.type() !== 'error') return;
        // web fonts are optional (and blocked in some sandboxes); ignore their load failures
        if (/fonts\./.test(m.location()?.url ?? '')) return;
        errors.push(`[${name}] ${m.text()}`);
    });
    page.on('pageerror', (e) => errors.push(`[${name}] ${e.message}`));
    await page.goto(BASE, { waitUntil: 'networkidle' }).catch(() => page.goto(BASE));
    await page.waitForSelector('.game-tile');
    await page.screenshot({ path: `${OUT}/${name}-menu.png` });
    await play(page);
    await context.close();
}

await run('desktop', { viewport: { width: 1280, height: 800 } }, async (page) => {
    await page.click('[data-game="snake"]');
    await page.waitForSelector('.game-canvas');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/desktop-ready.png` });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(400);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/desktop-playing.png` });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.overlay:not([hidden]) [data-cmd="resume"]');
    await page.screenshot({ path: `${OUT}/desktop-paused.png` });
    await page.keyboard.press('Escape');
    // run into the top wall
    await page.keyboard.press('ArrowUp');
    await page.waitForSelector('.overlay:not([hidden]) .game-over', { timeout: 8000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/desktop-gameover.png` });
});

await run('phone', { ...devices['iPhone 13'] }, async (page) => {
    await page.tap('[data-game="snake"]');
    await page.waitForSelector('.game-canvas');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/phone-ready.png` });
    await page.tap('[data-cmd="start"]');
    await page.waitForTimeout(500);
    await page.tap('.pad-up');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/phone-playing.png` });
});

// Block Drop: pieces fall, move, rotate and score; no errors.
await run('blocks-desktop', { viewport: { width: 1280, height: 800 } }, async (page) => {
    const score = async () => Number(await page.textContent('#hud-score'));
    await page.click('[data-game="blocks"]');
    await page.waitForSelector('.game-canvas');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.overlay[hidden]', { state: 'attached' });
    await page.waitForTimeout(300);
    for (let i = 0; i < 3; i++) {
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('x'); // hold
        await page.keyboard.press(' '); // hard drop
        await page.waitForTimeout(120);
    }
    await page.screenshot({ path: `${OUT}/blocks-desktop-playing.png` });
    if ((await score()) <= 0) errors.push('[blocks-desktop] hard drops did not score');
    // keep dropping until the stack reaches the top
    await page.keyboard.down(' ');
    await page.keyboard.up(' ');
    for (let i = 0; i < 40; i++) {
        await page.keyboard.press(' ');
        await page.waitForTimeout(40);
    }
    await page.waitForSelector('.overlay:not([hidden]) .game-over', { timeout: 5000 });
});

await run('blocks-phone', { ...devices['iPhone 13'] }, async (page) => {
    await page.tap('[data-game="blocks"]');
    await page.waitForSelector('.game-canvas');
    await page.tap('[data-cmd="start"]');
    await page.waitForTimeout(400);
    await page.tap('.pad-up'); // rotate
    await page.tap('.pad-left');
    await page.tap('.face-b'); // hold
    await page.tap('.face-a'); // hard drop
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/blocks-phone-playing.png` });
    const score = Number(await page.textContent('#hud-score'));
    if (score <= 0) errors.push('[blocks-phone] drop button did not score');
});

// Sky Siege: ship moves, fires, scores; touch layout has no up/down buttons.
await run('siege-desktop', { viewport: { width: 1280, height: 800 } }, async (page) => {
    const score = async () => Number(await page.textContent('#hud-score'));
    await page.click('[data-game="siege"]');
    await page.waitForSelector('.game-canvas');
    await page.keyboard.press('ArrowRight'); // starts the game
    await page.waitForSelector('.overlay[hidden]', { state: 'attached' });
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down(' ');
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
        // sweep across the formation while holding fire
        await page.keyboard.down(key);
        await page.waitForTimeout(1200);
        await page.keyboard.up(key);
    }
    await page.keyboard.up(' ');
    await page.screenshot({ path: `${OUT}/siege-desktop-playing.png` });
    if ((await score()) <= 0) errors.push('[siege-desktop] firing never scored');
});

await run('siege-phone', { ...devices['iPhone 13'] }, async (page) => {
    await page.tap('[data-game="siege"]');
    await page.waitForSelector('.game-canvas');
    await page.tap('[data-cmd="start"]');
    await page.waitForTimeout(300);
    for (let i = 0; i < 8; i++) {
        await page.tap('.face-a');
        await page.waitForTimeout(150);
    }
    await page.screenshot({ path: `${OUT}/siege-phone-playing.png` });
    if (await page.isVisible('.pad-up')) errors.push('[siege-phone] up button should be hidden');
});

// Maze Chase: steering scores pellets; touch layout is the plain d-pad.
await run('maze-desktop', { viewport: { width: 1280, height: 800 } }, async (page) => {
    const score = async () => Number(await page.textContent('#hud-score'));
    await page.click('[data-game="maze"]');
    await page.waitForSelector('.game-canvas');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2200); // READY! delay
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/maze-desktop-playing.png` });
    if ((await score()) <= 0) errors.push('[maze-desktop] steering never scored');
});

await run('maze-phone', { ...devices['iPhone 13'] }, async (page) => {
    await page.tap('[data-game="maze"]');
    await page.waitForSelector('.game-canvas');
    await page.tap('[data-cmd="start"]');
    await page.waitForTimeout(2200);
    await page.tap('.pad-right');
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/maze-phone-playing.png` });
    if (Number(await page.textContent('#hud-score')) <= 0) errors.push('[maze-phone] d-pad never scored');
});

// Play timer: picker remembers its choice; the HUD counts down only while playing; the lock
// screen appears when time runs out (a stored 3-second session stands in for waiting minutes).
await run('timer-desktop', { viewport: { width: 1280, height: 800 } }, async (page) => {
    await page.click('.timer-option:has-text("5m")');
    await page.reload();
    await page.waitForSelector('.game-tile');
    if ((await page.getAttribute('.timer-option:has-text("5m")', 'aria-pressed')) !== 'true') errors.push('[timer] choice not remembered');
    await page.click('[data-game="blocks"]');
    await page.waitForSelector('.game-canvas');
    if ((await page.textContent('#hud-timer')) !== '5:00') errors.push('[timer] HUD should start at 5:00');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2300);
    const clock = await page.textContent('#hud-timer');
    if (clock === '5:00' || clock === '4:59') errors.push(`[timer] HUD not counting down (${clock})`);
    await page.keyboard.press('Escape');
    const paused = await page.textContent('#hud-timer');
    await page.waitForTimeout(1500);
    if ((await page.textContent('#hud-timer')) !== paused) errors.push('[timer] counted while paused');
});

await run('timer-lock', { viewport: { width: 1280, height: 800 } }, async (page) => {
    await page.evaluate(() => localStorage.setItem('billys-arcade:timerMinutes', '0.05'));
    await page.reload();
    await page.waitForSelector('.game-tile');
    await page.click('[data-game="blocks"]');
    await page.waitForSelector('.game-canvas');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('hud-timer').textContent === '0:00', null, { timeout: 8000 });
    // the round is not cut off: it ends on its own, then the lock appears
    for (let i = 0; i < 40 && (await page.isHidden('.lock')); i++) {
        await page.keyboard.press(' ');
        await page.waitForTimeout(60);
    }
    await page.waitForSelector('.lock:not([hidden]) :text("Session complete")', { timeout: 6000 });
    await page.screenshot({ path: `${OUT}/timer-lock.png` });
    await page.click('[data-cmd="extend"]');
    if (await page.isVisible('.lock')) errors.push('[timer] lock should close after extending');
    await page.waitForSelector('.overlay:not([hidden]) [data-cmd="start"]');
    await page.click('[data-cmd="start"]');
    await page.waitForTimeout(300);
    if ((await page.textContent('#hud-timer')) === '0:00') errors.push('[timer] extension did not add time');
});

// Installable app: manifest and fonts are served, the service worker takes over, and the arcade
// still loads and plays with the network off. Landscape phones get controls beside the board.
{
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`[offline] ${e.message}`));
    await page.goto(BASE, { waitUntil: 'networkidle' }).catch(() => page.goto(BASE));
    await page.waitForSelector('.game-tile');
    const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).ok);
    if (!manifest) errors.push('[pwa] manifest not served');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload({ waitUntil: 'networkidle' }); // now controlled by the worker
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('.game-tile');
    await page.click('[data-game="snake"]');
    await page.waitForSelector('.game-canvas');
    const fontOk = await page.evaluate(() => document.fonts.check('12px "Press Start 2P"'));
    if (!fontOk) errors.push('[pwa] self-hosted font not loaded offline');
    await context.close();
}

await run('phone-landscape', { ...devices['iPhone 13 landscape'] }, async (page) => {
    await page.tap('[data-game="snake"]');
    await page.waitForSelector('.game-canvas');
    await page.waitForTimeout(300);
    const box = (sel) => page.locator(sel).first().boundingBox();
    const [canvas, dpad, face] = await Promise.all([box('.game-canvas'), box('.dpad'), box('.face-buttons')]);
    if (!(dpad.x + dpad.width <= canvas.x + 1)) errors.push('[landscape] d-pad should sit left of the board');
    // a finger sliding across the d-pad switches direction without lifting
    const centre = async (sel) => {
        const b = await box(sel);
        return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const [lx, ly] = await centre('.pad-left');
    const [rx, ry] = await centre('.pad-right');
    await page.mouse.move(lx, ly);
    await page.mouse.down();
    await page.mouse.move((lx + rx) / 2, ly, { steps: 4 });
    await page.mouse.move(rx, ry, { steps: 4 });
    const slid = await page.evaluate(() => [
        document.querySelector('.pad-left').classList.contains('is-down'),
        document.querySelector('.pad-right').classList.contains('is-down'),
    ]);
    await page.mouse.up();
    if (slid[0] || !slid[1]) errors.push(`[input] sliding left to right should switch buttons, got ${slid}`);
    // starfield: drawn, moving, and the board is translucent glass
    const sample = () =>
        page.evaluate(() => {
            const c = document.getElementById('starfield');
            const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let sum = 0;
            for (let i = 3; i < d.length; i += 4 * 7) sum = (sum * 31 + d[i] + i) % 1000003;
            return sum;
        });
    const before = await sample();
    await page.waitForTimeout(400);
    if (before === (await sample())) errors.push('[starfield] not moving');
    const glass = await page.evaluate(() => {
        const c = document.querySelector('.game-canvas');
        const px = c.getContext('2d').getImageData(2, 2, 1, 1).data;
        return px[3] > 0 && px[3] < 255;
    });
    if (!glass) errors.push('[glass] board background should be translucent');
    await page.screenshot({ path: `${OUT}/phone-landscape-playing.png` });
});

await browser.close();

if (errors.length) {
    console.error('Console errors:\n' + errors.join('\n'));
    process.exit(1);
}
console.log(`OK - screenshots in ${OUT}/`);
