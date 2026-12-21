import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const read = (f) => readFileSync(f, 'utf8');
const walk = (dir) =>
    readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));

test('service worker precaches exactly the shipped files', () => {
    const sw = read('sw.js');
    const listed = [...sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const shipped = [
        ...walk('src').filter((f) => f.endsWith('.js')),
        ...walk('styles'),
        ...walk('assets/icons'),
        'assets/fonts/press-start-2p-latin-400-normal.woff2',
        'index.html',
        'manifest.webmanifest',
    ].map((f) => `./${f}`);
    assert.deepEqual([...listed].filter((f) => f !== './').sort(), shipped.sort());
    assert.ok(listed.includes('./'));
    assert.match(sw, /const CACHE = 'billys-arcade-dev';/); // the deploy workflow rewrites this exact line
});

test('manifest is valid for installing, with relative URLs for GitHub Pages', () => {
    const m = JSON.parse(read('manifest.webmanifest'));
    assert.equal(m.display, 'standalone');
    assert.equal(m.orientation, 'portrait-primary');
    assert.equal(m.theme_color, '#07020f');
    assert.equal(m.start_url, './');
    const sizes = m.icons.map((i) => `${i.sizes}:${i.purpose}`);
    assert.ok(sizes.includes('192x192:any') && sizes.includes('512x512:any') && sizes.includes('512x512:maskable'));
    for (const icon of m.icons) {
        assert.ok(existsSync(icon.src), icon.src);
        assert.ok(!icon.src.startsWith('/'), 'absolute path would break under /billys-arcade/');
    }
});

test('the page links nothing absolute or external, so it works offline and under a sub-path', () => {
    const html = read('index.html');
    assert.ok(!/(href|src)="https?:/.test(html), 'no CDN links');
    assert.ok(!/(href|src)="\//.test(html), 'no root-relative URLs');
    assert.match(html, /rel="manifest"/);
    assert.match(html, /rel="apple-touch-icon"/);
    assert.ok(!/https?:\/\//.test(read('styles/arcade.css').replace(/\/\*[\s\S]*?\*\//g, '')), 'no external URLs in the CSS');
});

test('the Pages workflow ships only what the service worker caches', () => {
    const wf = read('.github/workflows/pages.yml');
    assert.match(wf, /deploy-pages/);
    assert.match(wf, /billys-arcade-dev/);
    for (const part of ['index.html', 'manifest.webmanifest', 'sw.js', 'src', 'styles', 'assets/fonts', 'assets/icons']) {
        assert.ok(wf.includes(part), part);
    }
});
