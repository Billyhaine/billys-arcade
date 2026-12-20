/**
 * Unified input. Keyboard, swipes and on-screen buttons all map to the same
 * small set of abstract actions, so games never deal with raw events.
 *
 * Actions: up, down, left, right, a, b, pause
 *
 * In `update(dt, input)` a game can ask:
 *   input.held('left')     -> is it being held right now?
 *   input.pressed('a')     -> was it pressed since the last update step?
 *   input.pressedList()    -> every press since the last step, in order
 *                             (useful when the order of quick taps matters)
 */
export const ACTIONS = ['up', 'down', 'left', 'right', 'a', 'b', 'pause'];

const KEYMAP = {
    arrowup: 'up',
    w: 'up',
    arrowdown: 'down',
    s: 'down',
    arrowleft: 'left',
    a: 'left',
    arrowright: 'right',
    d: 'right',
    ' ': 'a',
    z: 'a',
    enter: 'a',
    x: 'b',
    shift: 'b',
    escape: 'pause',
    p: 'pause',
};

const SWIPE_DISTANCE = 24; // CSS px before a drag counts as a swipe
const TAP_TIME = 250; // ms; a short touch with no swipe counts as "a"

export function createInput() {
    const held = new Set();
    let pressed = [];
    let enabled = false;

    const press = (action) => {
        if (!held.has(action)) pressed.push(action);
        held.add(action);
    };
    const release = (action) => held.delete(action);
    /** A press with no hold (swipes and taps). */
    const tap = (action) => pressed.push(action);

    window.addEventListener('keydown', (e) => {
        if (!enabled || e.metaKey || e.ctrlKey || e.altKey) return;
        const action = KEYMAP[e.key.toLowerCase()];
        if (!action) return;
        e.preventDefault();
        if (!e.repeat) press(action);
    });
    window.addEventListener('keyup', (e) => {
        const action = KEYMAP[e.key.toLowerCase()];
        if (action) release(action);
    });
    window.addEventListener('blur', () => held.clear());

    return {
        enable() {
            enabled = true;
        },
        disable() {
            enabled = false;
            held.clear();
            pressed = [];
        },
        held: (action) => held.has(action),
        pressed: (action) => pressed.includes(action),
        pressedList: () => pressed.slice(),
        /** Called by the host after each update step. */
        endStep() {
            pressed = [];
        },

        /** Swipes on `el` become direction taps; a quick touch becomes "a". */
        bindSwipe(el) {
            let pointerId = null;
            let startX = 0;
            let startY = 0;
            let startTime = 0;
            let swiped = false;

            el.addEventListener('pointerdown', (e) => {
                if (!enabled || e.pointerType === 'mouse') return;
                pointerId = e.pointerId;
                startX = e.clientX;
                startY = e.clientY;
                startTime = performance.now();
                swiped = false;
            });
            el.addEventListener('pointermove', (e) => {
                if (e.pointerId !== pointerId) return;
                const dx = e.clientX - startX;
                const dy = e.clientY - startY;
                if (Math.hypot(dx, dy) < SWIPE_DISTANCE) return;
                if (Math.abs(dx) > Math.abs(dy)) tap(dx > 0 ? 'right' : 'left');
                else tap(dy > 0 ? 'down' : 'up');
                // re-anchor so one continuous drag can chain several turns
                startX = e.clientX;
                startY = e.clientY;
                swiped = true;
            });
            el.addEventListener('pointerup', (e) => {
                if (e.pointerId !== pointerId) return;
                if (!swiped && performance.now() - startTime < TAP_TIME) tap('a');
                pointerId = null;
            });
            el.addEventListener('pointercancel', () => {
                pointerId = null;
            });
        },

        /** Any element under `root` with data-action="..." acts as a held button. */
        bindButtons(root) {
            root.querySelectorAll('[data-action]').forEach((btn) => {
                const action = btn.dataset.action;
                const up = () => {
                    release(action);
                    btn.classList.remove('is-down');
                };
                btn.addEventListener('pointerdown', (e) => {
                    if (!enabled) return;
                    e.preventDefault();
                    btn.setPointerCapture?.(e.pointerId);
                    press(action);
                    btn.classList.add('is-down');
                });
                btn.addEventListener('pointerup', up);
                btn.addEventListener('pointercancel', up);
                btn.addEventListener('lostpointercapture', up);
                btn.addEventListener('contextmenu', (e) => e.preventDefault());
            });
        },
    };
}
