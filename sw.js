/**
 * Offline support: cache-first for the whole app shell. The deploy workflow replaces CACHE with
 * the commit hash, so every deploy is a new cache and an update prompt. Keep PRECACHE in step with
 * the files (tests/pwa.test.js fails if they drift).
 */
const CACHE = 'billys-arcade-dev';
const PRECACHE = [
    './',
    './index.html',
    './manifest.webmanifest',
    './styles/arcade.css',
    './assets/fonts/press-start-2p-latin-400-normal.woff2',
    './assets/icons/apple-touch-icon.png',
    './assets/icons/icon-192.png',
    './assets/icons/icon-512.png',
    './assets/icons/icon-maskable-512.png',
    './assets/icons/icon.svg',
    './src/main.js',
    './src/pwa.js',
    './src/engine/audio.js',
    './src/engine/input.js',
    './src/engine/loop.js',
    './src/engine/screen.js',
    './src/engine/starfield.js',
    './src/engine/storage.js',
    './src/engine/timer.js',
    './src/games/registry.js',
    './src/games/blocks/index.js',
    './src/games/blocks/logic.js',
    './src/games/maze/index.js',
    './src/games/maze/logic.js',
    './src/games/siege/index.js',
    './src/games/siege/logic.js',
    './src/games/snake/index.js',
    './src/games/snake/logic.js',
];

self.addEventListener('install', (event) => {
    // No skipWaiting here: the page offers "Update ready" so a game is never reloaded mid-round.
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('message', (event) => {
    if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((names) => Promise.all(names.filter((n) => n.startsWith('billys-arcade-') && n !== CACHE).map((n) => caches.delete(n))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
    event.respondWith(
        caches.match(request, { ignoreSearch: true }).then(
            (hit) =>
                hit ||
                fetch(request)
                    .then((response) => {
                        if (response.ok) {
                            const copy = response.clone();
                            caches.open(CACHE).then((cache) => cache.put(request, copy));
                        }
                        return response;
                    })
                    .catch(() => (request.mode === 'navigate' ? caches.match('./index.html') : Response.error())),
        ),
    );
});
