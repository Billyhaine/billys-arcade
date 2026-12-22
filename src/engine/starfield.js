/**
 * Parallax starfield behind the whole arcade: four layers of stars drifting left at different
 * speeds (far = slow and dim, near = fast, streaked and tinted), so it reads as flying through space.
 *
 * One cheap canvas of plain rects, driven by its own requestAnimationFrame so it never touches game
 * timing. It stops while the tab is hidden, and under prefers-reduced-motion it draws one still frame.
 */
const LAYERS = [
    // speed in CSS px/s; streak = trail length as a fraction of speed (seconds)
    { count: 46, speed: 12, size: 1, alpha: 0.35, streak: 0, color: '255,255,255' },
    { count: 30, speed: 36, size: 1.5, alpha: 0.55, streak: 0.02, color: '220,210,255' },
    { count: 16, speed: 110, size: 2, alpha: 0.8, streak: 0.06, color: '255,255,255' },
    { count: 6, speed: 340, size: 2, alpha: 0.9, streak: 0.09, color: '0,229,255' },
    { count: 4, speed: 300, size: 2, alpha: 0.9, streak: 0.09, color: '255,43,214' },
];

export function createStarfield(canvas, rng = Math.random) {
    const ctx = canvas.getContext('2d');
    // x and y are 0..1 of the viewport, so a resize needs no re-seeding
    const stars = LAYERS.flatMap((layer, i) =>
        Array.from({ length: layer.count }, () => ({ layer: i, x: rng(), y: rng() })),
    );
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let w = 0;
    let h = 0;
    let rafId = 0;
    let last = 0;

    const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
    };

    function draw() {
        ctx.clearRect(0, 0, w, h);
        let current = -1;
        for (const s of stars) {
            const layer = LAYERS[s.layer];
            if (s.layer !== current) {
                current = s.layer;
                ctx.fillStyle = `rgba(${layer.color},${layer.alpha})`;
            }
            const len = layer.speed * layer.streak;
            ctx.fillRect(s.x * w - len, s.y * h, layer.size + len, layer.size);
        }
    }

    function frame(now) {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        for (const s of stars) {
            const layer = LAYERS[s.layer];
            s.x -= (layer.speed * dt) / w;
            if (s.x < -0.05) {
                s.x += 1.1;
                s.y = rng(); // a fresh height each lap, so the pattern never visibly repeats
            }
        }
        draw();
        rafId = requestAnimationFrame(frame);
    }

    const start = () => {
        cancelAnimationFrame(rafId);
        if (motion?.matches || document.hidden) return draw();
        last = performance.now();
        rafId = requestAnimationFrame(frame);
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', start);
    motion?.addEventListener?.('change', start);
    resize();
    start();
}
