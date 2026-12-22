# PlayStats games

Static HTML5 pixel games. No build step: plain ES modules served as files.

| Game | Folder | Score | Analytics `progress` step |
|------|--------|-------|---------------------------|
| Stack Tower | `stack-tower/` | boxes placed | every 5 boxes |
| Memory Flip | `memory-flip/` | `max(200, 5000 − 50·seconds − 50·misses)` | each pair found |
| Hive Mind | `hive-mind/` | nectar collected in 7 days (meadow holds 900) | each day |
| Queen Bees | `queen-bees/` | per board `max(base/4, base − 5·seconds)`, base 1000/1500/2000; **computed by the server** | each board solved |

**Hive Mind and the Bees Algorithm** (`hive-mind/logic.js`): the meadow is a sum of flower patches whose nectar drops as bees harvest them. 4 patches bloom on day 1 with half the nectar, and one more blooms somewhere each day after (`bloomDay`), so camping on one find loses to exploring. The rival hive runs the Bees Algorithm with 5 bees a day: 2 scouts sample random spots; the best known site gets 2 foragers and the next best 1, each searching a neighbourhood around the site; a site that doesn't improve has its neighbourhood shrunk (×0.6) and is abandoned after 2 such days. Everything is seeded (`createRng`) so tests are reproducible; they check the configuration, site moves, shrinking/abandonment, exploitation of a found patch and that it beats random search.

*A fair fight.* An earlier version let the player see the flowers (also around the rival's landings) and move first each day, and a simulated "find a flower, keep clicking it" player won 100% of games. Now the flowers stay hidden until the week ends, both hives only see the nectar each bee reports (coloured markers), both fly at the same time, and the rival also learns from the player's bees (`learn(results, observed)`). `logic.test.js` plays 200 simulated weeks per strategy: random tapping must win under 15% (measured ~4%), a sensible search on the reports 25–65% (~38%), and an expert that knows a patch's centre after one hit 60–95% (~72%).

**Queen Bees and server-made puzzles**: one queen per row, column and flower bed, none touching. Unlike the other games, the boards come from the API (`backend/…/puzzle/`), so the browser never has the answer:

1. `QueensGenerator` plants a random valid placement (backtracking, queens in neighbouring rows ≥ 2 columns apart), grows one flower bed from each queen with a randomised flood fill, then asks `QueensSolver` for a second solution. While there is one, it hands a cell where that solution's queen sits to a neighbouring bed (keeping beds connected), which breaks it without touching the planted solution. Boards with more than one single-cell bed are thrown away (free queens). An 8×8 board takes a few milliseconds.
2. The game asks for board n with `session.board(n)`, and sends the finished placement with `session.solveBoard(n, queens)`. The server checks the rules, times the board from when it issued it and returns the points; after board 3, `finish(totalPoints)` saves the run, and the server only accepts that exact score.
3. `queen-bees/logic.js` only highlights broken rules (red queens) and submits once the board is complete and valid. Controls: a tap cycles empty → ✕ → queen; a drag marks every cell it passes, or erases ✕ marks if it starts on one (`dragMode`/`paint`, queens are never changed by a drag). The canvas has `touch-action: none` so a swipe marks instead of scrolling.

**Dodge Runner**: a beetle jumps and slides through the garden. `dodge-runner/logic.js` runs the whole game in fixed 1/120 s steps without touching the DOM, so it plays the same on every screen and can be tested headlessly:

- `createRun(seed)` builds an endless course from a seeded generator. Gaps are measured in time (a full jump plus time to land and react), so they grow with the running speed. New obstacle kinds join one by one.
- `autopilot(run)` presses the buttons a careful player would. It plays the demo behind the start screen, and the tests let it run two minutes on 60 courses with timing errors of up to 60 ms: every course can be survived.
- `skyAt(metres)` fades dusk → night → dawn. `game.js` only reads input and draws; it pauses when the tab is hidden, and reduced motion turns off the demo and the crash shake.

## Run locally

```bash
docker compose up -d                      # from repo root
(cd backend && ./gradlew bootRun)         # API on :8080
npm start --prefix games                   # games on http://localhost:5500
```

The games must be opened via `http://localhost:5500`, which is in `CORS_ALLOWED_ORIGINS`. The API and dashboard URLs are set in `config.js`.

## Start and result screens

Every game plays itself behind its start card. The demo is silent, sends no analytics and saves nothing; with reduced motion it is a still picture. Queen Bees shows a fixed board there (`queen-bees/demo-board.js`), because real boards need the server. `page.finish()` counts the score up and marks a personal best. The card adapts to the size of the stage (container queries), so long messages fit from 320 px up.

## Structure

```
config.js                 API and dashboard URLs (replaced by the deploy build)
index.html, hub/          home page: hub.js (cards, best scores), garden.js (animated hero), previews.js (card scenes), paths.js (flight paths),
                          animate.js (draws only while visible; one still frame with reduced motion)
shared/playstats-sdk.js   auth, play sessions (events + score submission), leaderboards, live updates (watchGame)
shared/ui.js              login box, live leaderboard panel, "waking the server" banner
shared/pixel.js           low-res canvas + offscreen canvas helpers
shared/game-page.js       page plumbing every game shares: account, leaderboard, sound toggle, session, result overlay
shared/rng.js             seeded random generator (courses, meadows, tests)
shared/assets.js          sprite-sheet loader (Aseprite exports): draw() and tile()
shared/sound.js           synthesised 8-bit interaction sounds + shared mute setting
assets/, art/             sprite sheets and their Aseprite sources (see Art below)
shared/style.css          shared theme: Press Start 2P for titles and scores, Atkinson Hyperlegible for reading
<game>/index.html, game.js, logic.js (+ logic.test.js)
```

## Adding a game

1. Add it to the database with a Flyway migration (slug, name, plausibility limits).
2. Create `<slug>/index.html` (copy an existing page: it needs the overlay, `#sound`, `#account`, `#leaderboard`) and `game.js`:

   ```js
   const page = createGamePage('<slug>', { sounds: SOUNDS });
   const session = page.startSession();          // when play starts
   session.progress(level);                      // optional, drives the drop-off funnel
   page.finish({ score, title: 'Game over', text: '…' });  // overlay + saves the score
   ```

3. Add it to `GAMES` in `hub/hub.js` and give it a card scene in `hub/previews.js`.
4. Add a 1280×720 link-preview picture as `assets/og/<slug>.png` and point the page's `og:` tags at it (`shared/pages.test.js` checks this).

Keep the scoring within the game's server-side limits (max score, minimum session length, max points per second), or honest scores will be rejected. If the server can compute a game's score itself (like Queen Bees), implement `ScoreVerifier` in the backend: the submitted score must then match it exactly.

Scores are tied to the session: `startSession` sends the `start` event, and `finish` submits `{ score, sessionId }`. The server measures the play time from that start event, so a game never sends a duration. Each session can be scored once.

Put game rules in a separate `logic.js` (no DOM) with a `logic.test.js` next to it.

## Sound

Short 8-bit interaction sounds only (no music), **synthesised in code** with the Web Audio API — no audio files to download or license:

```js
const sfx = createSoundPlayer(SOUNDS);   // SOUNDS declared in the game's logic.js
sfx.play('flip');
```

- `shared/sound.js` builds each sound from square/triangle oscillators with pitch slides and filtered noise bursts (`SOUND_LIBRARY`).
- The audio context starts on the first tap or key press (browser autoplay rules).
- A **Sound: on/off** button in each game's header mutes all games (remembered per browser).
- `shared/sound.test.js` checks every sound a game declares exists and that combo chimes rise.

| Game | Interaction → sound |
|------|---------------------|
| Memory Flip | flip → `flip` (noise swish + tick), pair → `match` (rising chirp), wrong pair → `mismatch` (low buzz), Play → `button` |
| Stack Tower | drop → `place` (thud), perfect drops in a row → `combo-1`…`combo-4` (arpeggio, a minor third higher each time), missed box → `miss` (falling whoop), Play → `button` |
| Hive Mind | send a bee → `buzz`, bee collects nectar → `nectar` (plink), finds nothing → `empty`, Play → `button` (the rival's bees are silent) |
| Dodge Runner | jump → `jump` (rising chirp), slide → `slide` (swish), landing → `land` (thud), pollen → `pollen` (ping), crash → `crash`, Play → `button` |
| Queen Bees | queen → `queen` (buzz + chirp), queen breaking a rule → `clash` (low buzz), mark → `mark` (tick), board solved → `solved` (rising arpeggio), Play → `button` |

## Art (Aseprite)

Sprites are made in [Aseprite](https://www.aseprite.org) and exported to sprite sheets the games load at runtime.

```
art/palette.gpl            palette shared by all games: 32 object colours + 15 dusk tones for scenery (load it in Aseprite: Palette > Load)
art/*.aseprite             editable sources (memory-*, sparkle, hive-*, queen-bees, stack-*, garden-*, runner-*, favicon)
art/scripts/lib.lua        mask-to-pixel-art helpers: 1px outline + 3-tone shading lit from the top-left
art/scripts/<game>.lua     generate each game's .aseprite files
art/generate.sh            re-create the .aseprite files from the scripts (overwrites hand edits)
art/export.sh              export .aseprite files to assets/<game>.png + .json
assets/<game>.png + .json  what the browser loads (frames named "<file>/<tag>-<frame>")
favicon.png, apple-touch-icon.png   logo (32 px / 192 px), exported from art/favicon.aseprite
assets/logo.svg            the same logo as SVG, written by scripts/favicon.lua (also the dashboard's favicon)
shared/assets.js           loadAtlas(name) → atlas.draw(ctx, 'memory-icons/heart-0', x, y)
```

**Editing art:** open a file in `art/`, draw (keep each frame's tag name), save, then run `art/export.sh` and reload the game. The exported sheets are committed, so CI and Vercel never need Aseprite. `shared/assets.test.js` checks every frame a game uses exists with the right size.

**Adding sprites to a script:** describe the shape as a mask (`#`, `%`, `+` = shaded materials mapped to colour ramps, any palette letter = that exact colour, `.` = empty) and call `lib.shade(...)`; the outline and lighting are added automatically, so sprites stay consistent.

Sizes: Memory Flip icons 16×16 on 30×38 cards, sparkle 9×9 (4 frames, 80 ms). Hive Mind bees 12×10 (2-frame wings; player yellow, rival lavender), hives 22×20, flowers and honey drop 7×9, grass tile 16×16. Queen Bees queen 15×12 (normal and red "clash" frame). Stack Tower: box 24×12 (4 px ends, a 16 px middle that repeats, 7 colours plus two sawn ends), bench 88×12, three skies 16×256; scenery and bee come from the garden sheet, the path from Dodge Runner. Garden (home page): sky 16×180, three 256×72 layers that tile sideways, 48×48 props, bee 24×20 (4 frames). Dodge Runner: beetle 28×24 (run 4, jump 2, slide 2, crash), obstacles 32×24 and 24×20, pollen 11×11, three skies 16×190, path 64×28; hills, trees and flowers come from the garden sheet. Games draw on a 144 px wide canvas (Queen Bees: 144×144, Dodge Runner: 232×132, on phones 232×190) scaled up with `image-rendering: pixelated`.
