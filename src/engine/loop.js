/**
 * Fixed-timestep game loop.
 *
 * `update(dt)` always runs at a fixed `step` (default 1/60s) so game logic is
 * deterministic regardless of display refresh rate. `render()` runs once per
 * animation frame. Long gaps (tab switches, breakpoints) are clamped so the
 * game doesn't try to "catch up" hundreds of steps at once.
 */
export function createLoop({ update, render, step = 1 / 60 }) {
    let running = false;
    let rafId = 0;
    let last = 0;
    let acc = 0;

    const frame = (now) => {
        if (!running) return;
        acc += Math.min(0.25, (now - last) / 1000);
        last = now;
        while (acc >= step) {
            update(step);
            acc -= step;
        }
        render();
        rafId = requestAnimationFrame(frame);
    };

    return {
        start() {
            if (running) return;
            running = true;
            last = performance.now();
            acc = 0;
            rafId = requestAnimationFrame(frame);
        },
        stop() {
            running = false;
            cancelAnimationFrame(rafId);
        },
        get running() {
            return running;
        },
    };
}
