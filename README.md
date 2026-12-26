# ESCAPE IN 60 — Makeathon Pixel Edition

A standalone browser arcade game built with HTML, CSS and vanilla JavaScript. This is a separate edition; it does not modify the original `escape-in-60` repository.

## Run locally

Serve this folder over HTTP (ES modules do not reliably run from `file://`):

```bash
python -m http.server 8000
```

Open `http://localhost:8000`.

## Deploy on GitHub Pages

1. Create a **public** repository named `escape-in-60-pixel-edition`.
2. Upload the contents of this folder to the repository root. `index.html` must be at the root.
3. Open Settings → Pages.
4. Set Source to **Deploy from a branch**, branch to `main`, folder to `/(root)`, then Save.
5. The expected URL is `https://YOUR-USERNAME.github.io/escape-in-60-pixel-edition/`.

## Controls

- Desktop: Arrow keys or WASD. Hold a key for continuous movement.
- Mobile: Hold a directional pad button or swipe on the maze.
- Sound can be toggled from the header/game HUD.

## Competition rules

- Competition maze: 19 × 19 cells, 60-second limit.
- Every run gets a fresh procedurally generated maze.
- Key and exit are placed at non-trivial distances from the start and each other.
- Only successful runs are recorded; ranking is elapsed time ascending, then moves ascending.

The maze size is deliberately a starting competitive setting. Run several real trials on both laptop and phone before the event and tune `Maze.create()` in `js/maze.js` if the success rate is too low or high.

## Leaderboard and organiser tools — important limitation

Without Supabase credentials, the leaderboard is **LOCAL DEMO** and is stored in the current browser's localStorage. The organiser panel can delete records or clear this browser's local leaderboard, but it cannot clear records on other devices. Browser localStorage is not a secure global competition database.

To enable a shared leaderboard, configure a Supabase project and a server-side `submit-run` Edge Function that validates runs and enforces admin authorization. Never put a Supabase service-role key in browser code. The included `supabase-schema.sql` is a starting schema, not a complete anti-cheat system.

The organiser panel opens with the keyboard shortcut `Ctrl + Shift + A` (or `⌘ + Shift + A` on Mac). Set `window.ESCAPE60_ADMIN_PIN` before `js/main.js` if you want a custom local organiser PIN. The default is `CHANGE-ME` and must be changed before use. This local PIN is only a convenience gate, not secure authentication.

## Project structure

```text
index.html
css/style.css
js/main.js
js/maze.js
js/player.js
js/game.js
js/leaderboard.js
js/audio.js
supabase-schema.sql
 tests/maze.test.js
```
