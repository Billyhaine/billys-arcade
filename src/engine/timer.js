/**
 * Play timer ("structured distraction"): pure logic, no DOM. The host owns one timer for the
 * whole arcade session and ticks it only while a game is actually being played.
 */

export const TIMER_CHOICES = [0, 5, 10, 15, 20, 30]; // minutes; 0 = off
export const EXTENSION_MINUTES = 5;

export function createTimer(minutes = 0) {
    return { minutes, limit: minutes * 60, played: 0, started: false, expired: false, extended: false };
}

export const isEnabled = (t) => t.limit > 0;
export const remaining = (t) => Math.max(0, t.limit - t.played);

/** Count `dt` seconds if the game is being played. Returns 'expired' once, on the tick it runs out. */
export function tick(t, dt, playing) {
    if (!playing || !isEnabled(t) || t.expired) return null;
    t.started = true;
    t.played += dt;
    if (t.played >= t.limit) {
        t.played = t.limit;
        t.expired = true;
        return 'expired';
    }
    return null;
}

/** One extension per session, and only once time has run out. */
export const canExtend = (t) => t.expired && !t.extended;

export function extend(t) {
    if (!canExtend(t)) return false;
    t.limit += EXTENSION_MINUTES * 60;
    t.expired = false;
    t.extended = true;
    return true;
}

/** m:ss, rounded up so the clock never shows 0:00 while time is left. */
export function formatClock(seconds) {
    const whole = Math.ceil(Math.max(0, seconds) - 1e-9);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
