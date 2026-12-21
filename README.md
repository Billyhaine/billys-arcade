### Billy's Arcade

Just a playground wherein I can learn some framework-less js/html/css by building out a series
of arcade-style games & a wee "arcade" where you can select & play them.

**Games:** Snake, Block Drop, Sky Siege and Maze Chase (playable), plus a play timer for
"structured distraction" (pick 5–30 minutes on the menu). See [docs/roadmap.md](docs/roadmap.md).

#### Running it

ES modules need a web server (opening `index.html` directly won't work):

```sh
npm start        # or: python3 -m http.server 8000
```

Then open http://localhost:8000. Play with the keyboard (arrows/WASD, Enter, Esc) or, on a phone,
with swipes and the on-screen pad.

#### Install it on a phone

Once deployed to GitHub Pages it is an installable, offline-capable app.
iOS (Safari): Share > Add to Home Screen. Android (Chrome): menu > Install app.
When a new version is deployed, the menu shows "Update ready" and reloads only when tapped.

#### Tests

```sh
npm test         # game-rule unit tests, using Node's built-in test runner
```

#### For contributors and AI agents

Start with [CLAUDE.md](CLAUDE.md): structure, game contract, conventions and workflow.
Decisions are logged in [docs/decisions.md](docs/decisions.md).
