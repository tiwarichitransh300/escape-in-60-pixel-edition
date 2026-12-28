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
- Press an arrow or WASD, tap the directional pad, or swipe once to start
  moving. Your runner follows bends, goes straight through crossings and
  stops at dead ends or blocked junctions. Steer early to queue a turn.
- Use **Music** during setup to toggle the background loop without losing
  pickup and escape sounds. The speaker control in the header or game HUD
  mutes everything. The music accelerates for the final 20 seconds and
  stops on quit, win or loss.

## Difficulty and competition rules

Choose a difficulty on the player setup screen. Easy is selected by default.
Every run has a new maze and a fixed 60-second clock.

| Mode | Keys | Maze | Shortest winning route |
| --- | ---: | ---: | ---: |
| Easy | 1 | 13 × 13 | 62-80 moves |
| Medium | 2 | 16 × 16 | 132-156 moves |
| Tough | 3 | 18 × 18 | 192-218 moves |

Each maze has at least two forks with a choice between a green bolt and a
red enemy. A bolt speeds you up by 45% for 3 seconds with a rising sound.
An enemy slows you by 35% for 1.8 seconds with a low crunch. Each disappears
on contact. The latest effect replaces the previous one. Both routes rejoin,
and you can always finish without hitting an enemy.

On Tough, distant corridors dim. Collect all gold keys in any order to reveal
the gate, then reach it before time runs out. Keys never add time. The score
shows the milliseconds left at escape.

### Rankings

- **Overall** puts every Tough escape ahead of Medium, then Easy. A 55-second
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
The external `submit-run` Edge Function should enforce the 60-second limit
for new submissions, verify the difficulty against the issued run and save the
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
Select a **Runner emoji** to display next to the name on that board. The
seven choices match the game runners. The recorded run stays unchanged.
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
