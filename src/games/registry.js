/**
 * Every cabinet in the arcade. `status: 'ready'` entries are playable and
 * provide `load()`, which lazily imports the game module. 'soon' entries are
 * shown on the menu as locked.
 *
 * Names and art are original. The games follow classic arcade *genres*, but
 * must not copy trademarked names, characters or sprites (see docs/decisions.md).
 */
export const GAMES = [
    {
        id: 'snake',
        title: 'Snake',
        tagline: 'Eat. Grow. Don\'t bite yourself.',
        color: '#39ff14',
        status: 'ready',
        load: () => import('./snake/index.js'),
    },
    {
        id: 'blocks',
        title: 'Block Drop',
        tagline: 'Stack falling blocks, clear lines.',
        color: '#00e5ff',
        status: 'ready',
        load: () => import('./blocks/index.js'),
    },
    {
        id: 'siege',
        title: 'Sky Siege',
        tagline: 'Hold the line against the descending fleet.',
        color: '#ff2bd6',
        status: 'ready',
        load: () => import('./siege/index.js'),
    },
    {
        id: 'maze',
        title: 'Maze Chase',
        tagline: 'Clear the maze. Outrun the hunters.',
        color: '#ffe600',
        status: 'ready',
        load: () => import('./maze/index.js'),
    },
];
