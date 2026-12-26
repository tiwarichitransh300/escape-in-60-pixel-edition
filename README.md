# ESCAPE IN 60 - Makeathon Pixel Edition

A standalone browser arcade game built with HTML, CSS and vanilla JavaScript. This is a separate edition; it does not modify the original `escape-in-60` repository.

## Run locally

For the event preview, run the built-in local server from this folder with
Node.js 24. No package installation is required.

```bash
node server.mjs
```

Open `http://127.0.0.1:8060/`. Keep using the same URL and browser profile
to keep your local leaderboard. The official GitHub Pages game uses a
hosted verifier. The local event server works independently.

## Deploy on GitHub Pages

1. Create a **public** repository named `escape-in-60-pixel-edition`.
2. Upload the contents of this folder to the repository root. `index.html` must be at the root.
3. Open Settings → Pages.
4. Set Source to **Deploy from a branch**, branch to `main`, folder to `/(root)`, then Save.
5. The expected URL is `https://YOUR-USERNAME.github.io/escape-in-60-pixel-edition/`.

## Controls

- Pick a runner during setup. The maze, HUD and map legend show your selection.
- Desktop: Arrow keys or WASD. Hold a key for continuous movement.
- Mobile: Hold a directional pad button or swipe on the maze.
- Use **Music** during setup to toggle the background loop without losing
  pickup and escape sounds. The speaker control in the header or game HUD
  mutes everything. Music starts with the run and stops on quit, win or loss.

## Difficulty and competition rules

Choose a difficulty on the player setup screen. Easy is selected by default.
Every run starts with 60 seconds and a new maze.

| Mode | Keys required | Time added in pickup order | Maximum time | Shortest winning route |
| --- | ---: | --- | ---: | ---: |
| Easy | 1 | None | 60 s | 72-94 moves |
| Medium | 2 | +8 s on the first key only | 68 s | 196-222 moves |
| Tough | 3 | +8 s, +5 s, +3 s | 76 s | 226-257 moves |

Easy and Medium have 19 × 19 mazes. Easy puts the key on the direct path to
the exit. Medium adds a deep side passage. Tough expands the maze to 21 × 21
and normally requires two separate detours. Your runner lights up nearby
walls while distant corridors dim. Keys and the portal stay visible.

Collect the gold keys in any order. Each key adds its bonus to the remaining
time once. When the portal opens, step onto it before the timer reaches zero.
The score shows the milliseconds left at escape. The leaderboard ranks
successful escapes by difficulty and elapsed time.

### Rankings

- **Overall** puts every Tough escape ahead of Medium, then Easy. A 65-second
  Tough win outranks a 20-second Easy win.
- **Easy**, **Medium** and **Tough** each show that mode's best escapes.
- Each board shows ten unique players. Within a mode, the fastest time in
  milliseconds wins. The table displays seconds to two decimal places.
  Fewer moves break time ties. Identical results are
  ordered alphabetically by nickname.
- Use one nickname per player. Capitalization does not matter. Two people
  using the same nickname share a place. Result screens show personal ranks
  when the player is in the overall or current mode's top ten.

The browser retains up to 100 classified wins, protecting each mode's top
ten. Older local records without a difficulty stay under **Earlier scores**
and do not compete. Reset clears every mode and this earlier history.

## Tests

Run `node --test` from the repository root with Node.js 24. The tests use
Node's built-in test runner and require no package installation.

## Leaderboard and organiser tools - important limitation

On the local leaderboard, **Reset leaderboard** followed by **Clear scores**
erases all local runs, including those outside the top ten. If there are manual
placements or targets, clearing them also requires the organiser PIN. **Cancel** keeps the
scores. The reset button and organiser editor are disabled for shared rankings.

Without Supabase credentials, the leaderboard is **LOCAL DEMO** and is stored in the current browser's localStorage. The organiser panel can delete records or clear this browser's local leaderboard, but it cannot clear records on other devices. Browser localStorage is not a secure global competition database.

To enable a shared leaderboard, configure a Supabase project and a server-side `submit-run` Edge Function that validates runs and enforces admin authorization. Never put a Supabase service-role key in browser code. The included `supabase-schema.sql` is a starting schema, not a complete anti-cheat system.

For shared rankings, the sample schema targets PostgreSQL 15 or later. It
adds a nullable `difficulty` column for compatibility with historical rows
and a `leaderboard_best` view that returns up to ten players per mode.
Existing databases with a 60,000 ms limit also need their constraint updated
to 76,000 ms. The external `submit-run` Edge Function must verify the submitted
difficulty against the issued run, check earned bonuses, and save the verified
`easy`, `medium` or `tough` value. Unclassified records are omitted from the view.

### Organiser access on the published game

The official GitHub Pages link uses a hosted PIN verifier. Organisers can
use the same live PIN in any browser. Scores and placements stay in each
browser profile. The verifier receives a digest when signing changes and
never needs the player list. Gameplay and reading saved scores do not
require contact with the verifier.

Changing the PIN on the published game changes it for every live-site
organiser and invalidates existing signing sessions. Keep the PIN private.
The separate local preview retains its own PIN. Other copies of the site
have no access to the hosted editor.

### Local organiser access

The host reads the encrypted `MLSC-Organiser.vault` from the parent directory
of this checkout at startup. Keep it outside the repository and web root.
Store the original private key offline. The server checks the six-digit PIN
and signs changes locally. Only the public verification key ships in the game.
Without the matching vault the game still runs with editing disabled.
Five failed attempts trigger a 30-second cooldown. Closing the editor, hiding
the tab or reaching 90 seconds locks the editor.

To update the PIN, select **Change PIN** on the unlock screen. Enter the
current PIN, type the new six-digit PIN twice and select **Save PIN**. Sign
in again with the new PIN. The server replaces the encrypted vault while
keeping the same signing key so existing placements remain valid.

Choose a board and slot from 1 to 10, or select a row in the standings.
For a challenge, enter a nickname, time in seconds and moves, then choose
**Save target**. For Overall, also choose the difficulty. The slot identifies
the entry for editing. Its rank follows difficulty, time and moves like a
recorded run. A real escape wins an exact tie with a target. Targets never
count as recorded escapes.

Leave both numbers blank to reserve a **Manual** position using a player's
existing stats. New names show a dash for missing stats. Removing either
kind of placement restores automatic rankings. CSV exports contain original
runs only.

Local storage is under the browser user's control. Signed placements do not
prevent someone with access to the computer from deleting local data or
changing the game itself. Use server-side authorisation for a shared event.

## Project structure

```text
index.html
style.css
main.js
maze.js
player.js
game.js
leaderboard.js
organiser.js
server.mjs
audio.js
sounds/theme.wav
sounds/pickup.wav
sounds/escape.wav
supabase-schema.sql
maze.test.js
game.test.js
leaderboard.test.js
organiser.test.js
server.test.js
audio.test.js
```
