# PlayStats games

Static HTML5 pixel games. No build step: plain ES modules served as files.

| Game | Folder | Score | Analytics `progress` step |
|------|--------|-------|---------------------------|
| Stack Tower | `stack-tower/` | blocks placed | every 5 blocks |
| Memory Flip | `memory-flip/` | `max(200, 5000 − 50·seconds − 50·misses)` | each pair found |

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
shared/playstats-sdk.js   auth, play sessions (events + score submission), leaderboards
shared/ui.js              login box, leaderboard panel, "waking the server" banner
shared/pixel.js           low-res canvas + text-grid sprite helpers
shared/sprites.js         Memory Flip card icons (10×10)
shared/style.css          retro theme (Press Start 2P font)
<game>/index.html, game.js, logic.js (+ logic.test.js)
hub.js                    game hub page script
```

## Adding a game

1. Add it to the database with a Flyway migration (slug, name, plausibility limits).
2. Create `<slug>/index.html` and `game.js`, then call the SDK:

   ```js
   const session = startSession('<slug>');   // when play starts
   session.progress(level);                  // optional, drives the drop-off funnel
   const result = await session.finish(score);
   window.addEventListener('pagehide', () => session.active && session.quit());
   ```

3. Add it to `PLAYABLE` in `hub.js`.

Keep the scoring within the game's server-side limits (max score, minimum session length, max points per second), or honest scores will be rejected.

Scores are tied to the session: `startSession` sends the `start` event, and `finish` submits `{ score, sessionId }`. The server measures the play time from that start event, so a game never sends a duration. Each session can be scored once.

Put game rules in a separate `logic.js` (no DOM) with a `logic.test.js` next to it.

## Art

Everything is drawn in code at a low resolution (144 px wide) and scaled up with `image-rendering: pixelated`.

- **Card icons** are text grids in `shared/sprites.js`. Each character is one pixel, and the colors are the keys of `PALETTE` in `pixel.js`.
- **To use Aseprite art instead:** export a PNG at 1× scale, load it with `new Image()`, and draw it with `ctx.drawImage` where the game currently draws `makeSprite(...)` output. Card faces are 30×38 px with a 20×20 icon area. Stack Tower blocks are 8 px tall.
