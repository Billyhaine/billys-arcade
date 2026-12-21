/**
 * Registers the service worker (offline play) and shows an "Update ready" button when a newer
 * version has been downloaded. Reloading only happens when the player taps it, never mid-game.
 */
export function registerServiceWorker(updateButton) {
    if (!('serviceWorker' in navigator)) return;
    let refreshRequested = false;

    const offerUpdate = (worker) => {
        updateButton.hidden = false;
        updateButton.onclick = () => {
            refreshRequested = true;
            worker.postMessage('SKIP_WAITING');
        };
    };

    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshRequested) location.reload();
    });

    navigator.serviceWorker
        .register('./sw.js')
        .then((registration) => {
            if (registration.waiting && navigator.serviceWorker.controller) offerUpdate(registration.waiting);
            registration.addEventListener('updatefound', () => {
                const worker = registration.installing;
                worker?.addEventListener('statechange', () => {
                    if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
                });
            });
        })
        .catch(() => {
            /* private mode or an unsupported context: the arcade works fine without it */
        });
}
