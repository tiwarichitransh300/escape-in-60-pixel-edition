# ESCAPE IN 60 - Makeathon Pixel Edition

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

## Difficulty and competition rules

Choose a difficulty on the player setup screen. Easy is selected by default.
Every run starts with 60 seconds and a new 19 × 19 maze.

| Mode | Keys required | Time added in pickup order | Maximum time | Shortest winning route |
| --- | ---: | --- | ---: | ---: |
| Easy | 1 | None | 60 s | 72-94 moves |
| Medium | 2 | +8 s on the first key only | 68 s | 132-154 moves |
| Tough | 3 | +8 s, +5 s, +3 s | 76 s | 196-222 moves |

On Easy the key is on the direct path to the exit. Medium usually requires
a short trip down a side passage. Tough takes you deeper into a side passage
and requires a faster pace even after collecting all three bonuses.

Collect the gold keys in any order. Each key adds its bonus to the remaining
time once. When the portal opens, step onto it before the timer reaches zero.
The score shows the milliseconds left at escape. The leaderboard ranks wins
across all modes by actual elapsed time, then by fewest moves.

## Tests

Run `node --test` from the repository root with Node.js 24. The tests use
Node's built-in test runner and require no package installation.

## Leaderboard and organiser tools - important limitation

On the local leaderboard, anyone using the browser can select **Reset leaderboard**
and then **Clear scores** to erase all local runs, including those outside the
top ten. **Cancel** keeps the scores. This button is hidden for shared rankings.

Without Supabase credentials, the leaderboard is **LOCAL DEMO** and is stored in the current browser's localStorage. The organiser panel can delete records or clear this browser's local leaderboard, but it cannot clear records on other devices. Browser localStorage is not a secure global competition database.

To enable a shared leaderboard, configure a Supabase project and a server-side `submit-run` Edge Function that validates runs and enforces admin authorization. Never put a Supabase service-role key in browser code. The included `supabase-schema.sql` is a starting schema, not a complete anti-cheat system.

For existing deployments, update the database's 60,000 ms limit to 76,000 ms
and verify earned bonuses in the server-side run validator. The Edge Function
is external to this repository.

The organiser panel opens with the keyboard shortcut `Ctrl + Shift + A` (or `⌘ + Shift + A` on Mac). Set `window.ESCAPE60_ADMIN_PIN` before `js/main.js` if you want a custom local organiser PIN. The default is `CHANGE-ME` and must be changed before use. This local PIN is only a convenience gate, not secure authentication.

## Project structure

```text
index.html
style.css
main.js
maze.js
player.js
game.js
leaderboard.js
audio.js
supabase-schema.sql
maze.test.js
game.test.js
leaderboard.test.js
```
