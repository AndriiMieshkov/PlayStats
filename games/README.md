# PlayStats games

Static HTML5 pixel games. No build step: plain ES modules served as files.

| Game | Folder | Score | Analytics `progress` step |
|------|--------|-------|---------------------------|
| Stack Tower | `stack-tower/` | blocks placed | every 5 blocks |
| Memory Flip | `memory-flip/` | `max(200, 5000 − 50·seconds − 50·misses)` | each pair found |
| Hive Mind | `hive-mind/` | nectar collected in 7 days (meadow holds 900) | each day |

**Hive Mind and the Bees Algorithm** (`hive-mind/logic.js`): the meadow is a sum of flower patches whose nectar drops as bees harvest them. The rival hive runs the Bees Algorithm with 5 bees a day: 2 scouts sample random spots; the best known site gets 2 foragers and the next best 1, each searching a neighbourhood around the site; a site that doesn't improve has its neighbourhood shrunk (×0.6) and is abandoned after 2 such days. Everything is seeded (`createRng`) so tests are reproducible; they check the configuration, site moves, shrinking/abandonment, exploitation of a found patch and that it beats random search.

## Run locally

```bash
docker compose up -d                      # from repo root
(cd backend && ./gradlew bootRun)         # API on :8080
python3 -m http.server 5500 -d games      # games on http://localhost:5500
```

The games must be opened via `http://localhost:5500`, which is in `CORS_ALLOWED_ORIGINS`. The API URL is set in `config.js`.

## Structure

```
config.js                 API base URL
index.html                game hub
shared/playstats-sdk.js   auth, play sessions (events + score submission), leaderboards, live updates (watchGame)
shared/ui.js              login box, live leaderboard panel, "waking the server" banner
shared/pixel.js           low-res canvas + offscreen canvas helpers
shared/game-page.js       page plumbing every game shares: account, leaderboard, sound toggle, session, result overlay
shared/assets.js          sprite-sheet loader (Aseprite exports)
shared/sound.js           synthesised 8-bit interaction sounds + shared mute setting
assets/, art/             sprite sheets and their Aseprite sources (see Art below)
shared/style.css          retro theme (Press Start 2P font)
<game>/index.html, game.js, logic.js (+ logic.test.js)
hub.js                    game hub page script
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

3. Add it to `PLAYABLE` in `hub.js`.

Keep the scoring within the game's server-side limits (max score, minimum session length, max points per second), or honest scores will be rejected.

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
| Stack Tower | drop → `place` (thud), perfect drops in a row → `combo-1`…`combo-4` (arpeggio, a minor third higher each time), missed block → `miss` (falling whoop), Play → `button` |
| Hive Mind | send a bee → `buzz`, bee collects nectar → `nectar` (plink), finds nothing → `empty`, Play → `button` (the rival's bees are silent) |

## Art (Aseprite)

Sprites are made in [Aseprite](https://www.aseprite.org) and exported to sprite sheets the games load at runtime.

```
art/palette.gpl            32-colour palette shared by all games (load it in Aseprite: Palette > Load)
art/*.aseprite             editable sources (memory-*, sparkle, hive-*, favicon)
art/scripts/lib.lua        mask-to-pixel-art helpers: 1px outline + 3-tone shading lit from the top-left
art/scripts/<game>.lua     generate each game's .aseprite files
art/generate.sh            re-create the .aseprite files from the scripts (overwrites hand edits)
art/export.sh              export .aseprite files to assets/<game>.png + .json
assets/<game>.png + .json  what the browser loads (frames named "<file>/<tag>-<frame>")
favicon.png, apple-touch-icon.png   site icon (32 px / 192 px), exported from art/favicon.aseprite
shared/assets.js           loadAtlas(name) → atlas.draw(ctx, 'memory-icons/heart-0', x, y)
```

**Editing art:** open a file in `art/`, draw (keep each frame's tag name), save, then run `art/export.sh` and reload the game. The exported sheets are committed, so CI and Vercel never need Aseprite. `shared/assets.test.js` checks every frame a game uses exists with the right size.

**Adding sprites to a script:** describe the shape as a mask (`#`, `%`, `+` = shaded materials mapped to colour ramps, any palette letter = that exact colour, `.` = empty) and call `lib.shade(...)`; the outline and lighting are added automatically, so sprites stay consistent.

Sizes: Memory Flip icons 16×16 on 30×38 cards, sparkle 9×9 (4 frames, 80 ms). Hive Mind bees 12×10 (2-frame wings; player yellow, rival lavender), hives 22×20, flowers and honey drop 7×9, grass tile 16×16. Games draw on a 144 px wide canvas scaled up with `image-rendering: pixelated`.
