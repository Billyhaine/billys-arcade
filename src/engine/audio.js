/**
 * Chiptune-style sound effects generated with the Web Audio API, so the
 * arcade ships no audio files. Browsers only allow audio after a user gesture,
 * so `unlock()` is called on the first key press or tap.
 */
import { storage } from './storage.js';

let audioCtx = null;
let muted = storage.get('muted', false);

function context() {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return null;
        audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
}

/** Plays a single tone, optionally sliding to another frequency. */
export function tone({ freq = 440, to = null, dur = 0.1, type = 'square', vol = 0.06, delay = 0 } = {}) {
    if (muted) return;
    const ac = context();
    if (!ac) return;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
}

const arpeggio = (notes, gap, opts = {}) =>
    notes.forEach((freq, i) => tone({ freq, dur: gap * 1.4, delay: i * gap, ...opts }));

/** Shared effects. Games can add their own with `tone()`. */
const PRESETS = {
    select: () => tone({ freq: 660, to: 990, dur: 0.06 }),
    start: () => arpeggio([523, 659, 784, 1047], 0.07),
    pause: () => tone({ freq: 440, dur: 0.08 }),
    eat: () => tone({ freq: 880, to: 1320, dur: 0.06 }),
    die: () => tone({ freq: 380, to: 55, dur: 0.6, type: 'sawtooth', vol: 0.08 }),
    highscore: () => arpeggio([784, 988, 1175, 1568, 1175, 1568], 0.08),
    denied: () => tone({ freq: 150, dur: 0.12, type: 'square', vol: 0.05 }),
};

export const sfx = {
    play(name) {
        PRESETS[name]?.();
    },
    tone,
    unlock() {
        if (!muted) context();
    },
    get muted() {
        return muted;
    },
    setMuted(value) {
        muted = value;
        storage.set('muted', value);
        if (!value) context();
    },
};
