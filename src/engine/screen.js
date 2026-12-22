/**
 * Creates a canvas with a fixed *logical* resolution (what games draw in) that
 * is scaled to fit its container, at full device-pixel sharpness.
 *
 * Games always draw in logical units: a 320x320 game draws as if the canvas
 * were 320x320, whatever size it is actually shown at.
 */
export function createScreen(container, width, height) {
    const canvas = document.createElement('canvas');
    canvas.className = 'game-canvas';
    container.prepend(canvas);

    const ctx = canvas.getContext('2d');
    let scale = 1;

    const fit = () => {
        const box = container.getBoundingClientRect();
        const fitScale = Math.max(0.1, Math.min(box.width / width, box.height / height));
        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${Math.floor(width * fitScale)}px`;
        canvas.style.height = `${Math.floor(height * fitScale)}px`;
        canvas.width = Math.round(width * fitScale * dpr);
        canvas.height = Math.round(height * fitScale * dpr);
        scale = fitScale * dpr;
    };

    const observer = new ResizeObserver(fit);
    observer.observe(container);
    fit();

    return {
        canvas,
        ctx,
        width,
        height,
        /** Call before each render so drawing happens in logical units. */
        begin() {
            // clear first: board backgrounds are translucent (glass), so old frames must not build up
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.imageSmoothingEnabled = false;
        },
        destroy() {
            observer.disconnect();
            canvas.remove();
        },
    };
}
