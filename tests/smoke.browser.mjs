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

await browser.close();

if (errors.length) {
    console.error('Console errors:\n' + errors.join('\n'));
    process.exit(1);
}
console.log(`OK - screenshots in ${OUT}/`);
