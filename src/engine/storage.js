/**
 * Small localStorage wrapper. Storage can be unavailable (private browsing,
 * blocked site data), so every access is guarded and falls back silently.
 */
const PREFIX = 'billys-arcade:';
const MAX_SCORES = 5;

export const storage = {
    get(key, fallback) {
        try {
            const raw = localStorage.getItem(PREFIX + key);
            return raw === null ? fallback : JSON.parse(raw);
        } catch {
            return fallback;
        }
    },
    set(key, value) {
        try {
            localStorage.setItem(PREFIX + key, JSON.stringify(value));
        } catch {
            /* storage unavailable: ignore */
        }
    },
};

export function getHighScores(gameId) {
    const list = storage.get(`scores:${gameId}`, []);
    return Array.isArray(list) ? list : [];
}

export function getBestScore(gameId) {
    return getHighScores(gameId)[0]?.score ?? 0;
}

/**
 * Records a score in the game's top-5 table.
 * @returns the 0-based rank it landed at, or -1 if it didn't make the table.
 */
export function submitScore(gameId, score) {
    if (!(score > 0)) return -1;
    const entry = { score, at: Date.now() };
    const top = [...getHighScores(gameId), entry]
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_SCORES);
    storage.set(`scores:${gameId}`, top);
    return top.indexOf(entry);
}
