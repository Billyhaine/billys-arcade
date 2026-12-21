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

await browser.close();

if (errors.length) {
    console.error('Console errors:\n' + errors.join('\n'));
    process.exit(1);
}
console.log(`OK - screenshots in ${OUT}/`);
