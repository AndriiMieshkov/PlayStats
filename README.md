# PlayStats

[![Backend CI](https://github.com/AndriiMieshkov/PlayStats/actions/workflows/backend.yml/badge.svg)](https://github.com/AndriiMieshkov/PlayStats/actions/workflows/backend.yml)
[![Dashboard CI](https://github.com/AndriiMieshkov/PlayStats/actions/workflows/dashboard.yml/badge.svg)](https://github.com/AndriiMieshkov/PlayStats/actions/workflows/dashboard.yml)
[![Games CI](https://github.com/AndriiMieshkov/PlayStats/actions/workflows/games.yml/badge.svg)](https://github.com/AndriiMieshkov/PlayStats/actions/workflows/games.yml)

A mini-game platform with leaderboards and analytics. Players play small HTML5 games, scores and gameplay events go to a Java backend, and a dashboard shows the stats.

## Live demo

| | |
|---|---|
| 🎮 Games | https://playstats-games-one.vercel.app |
| 📊 Dashboard | https://playstats-dashboard.vercel.app |
| 📖 API docs | https://playstats-api.onrender.com/swagger-ui.html |

The API runs on a free plan that sleeps when idle, so the first request can take up to a minute ("Waking the server…").

| Dashboard | Hive Mind |
|---|---|
| ![Analytics dashboard](docs/screenshots/dashboard.jpg) | ![Hive Mind game with the rival's search areas shown](docs/screenshots/hive-mind.jpg) |

| Stack Tower | Memory Flip |
|---|---|
| ![Stack Tower game](docs/screenshots/stack-tower.jpg) | ![Memory Flip game](docs/screenshots/memory-flip.jpg) |

Deployment: [docs/DEPLOY.md](docs/DEPLOY.md) (Render + Neon + Vercel, all free tier).

## Tech stack

| Layer | Tech |
|-------|------|
| Backend | Java 21, Spring Boot 4, Gradle, Spring Security (JWT) |
| Database | PostgreSQL, Flyway migrations |
| Dashboard | React 19, Vite, TypeScript, Recharts, Vitest |
| Games | HTML5 canvas, vanilla JS modules, Aseprite pixel art, Web Audio synth |
| Testing | JUnit 5, Testcontainers |
| DevOps | Docker, Docker Compose, GitHub Actions |
| Hosting | Render (API, Docker), Neon (Postgres), Vercel (games, dashboard) |

## Games

| Game | Idea |
|------|------|
| **Hive Mind** | Out-forage a rival hive driven by the **Bees Algorithm** (Pham et al., 2005): scouts, elite/selected sites, neighbourhood shrinking and site abandonment on a meadow that depletes as bees harvest it. A toggle draws the algorithm's search areas live. The algorithm is tested to beat random search by >1.5× and to drain most of a rich patch once found. |
| **Stack Tower** | Timing game: drop sliding blocks; overhangs are cut, perfect drops build a combo. |
| **Memory Flip** | Find 8 pairs fast with few misses. |

All three are vanilla JS on a 144 px canvas with Aseprite pixel art and synthesised 8-bit sounds (no engine, no audio files).

## Features

- Player accounts with JWT auth
- Score submission with server-side validation (rate limits, plausibility checks)
- Global and weekly leaderboards
- Gameplay analytics (start / finish / drop-off funnel)
- Dashboard with plays per day, completion rate, drop-off funnel and top players ✅
- OpenAPI / Swagger docs ✅

## Project structure

```
backend/     Spring Boot API
dashboard/   React dashboard
games/       HTML5 games
docs/        Architecture and API notes
```

## Getting started

```bash
cp .env.example .env   # then fill in real values
```

Requires Docker. Start the local database:

```bash
docker compose up -d   # Postgres 18 on localhost:5432
```

### Games

```bash
python3 -m http.server 5500 -d games   # http://localhost:5500 (backend must be running)
```

See [games/README.md](games/README.md) for the SDK and how to add a game. Tests: `cd games && npm test` (Node's built-in runner, no dependencies).

### Dashboard

```bash
cd dashboard
npm install
npm run dev     # http://localhost:5173 (backend must be running; reads VITE_API_URL from ../.env)
npm test        # unit + component tests (Vitest, Testing Library)
npm run build   # type-check + production build
```

### Backend

Requires a JDK 17+ to run Gradle. Java 21 is downloaded automatically by the Gradle toolchain.
The backend reads `../.env` automatically; Flyway applies migrations on startup.

```bash
cd backend
./gradlew test      # run tests (spins up a throwaway Postgres via Testcontainers)
./gradlew check     # tests + coverage gate (min 80% lines); report: build/reports/jacoco/test/html/index.html
./gradlew bootRun   # start API on http://localhost:8080 (change with SERVER_PORT in .env)
curl localhost:8080/api/health
```

## API

Interactive docs: **http://localhost:8080/swagger-ui.html** (OpenAPI JSON at `/v3/api-docs`). Use **Authorize** with a token from register/login to try protected endpoints.

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/health` | – | Service status |
| POST | `/api/auth/register` | – | Create account → `{ token, expiresAt, player }` |
| POST | `/api/auth/login` | – | Log in with username + password → `{ token, expiresAt, player }` |
| GET | `/api/players/me` | Bearer JWT | Current player |
| GET | `/api/games` | – | List games |
| POST | `/api/games/{slug}/scores` | Bearer JWT | Submit `{ score, sessionId }` → saved score + `personalBest` |
| GET | `/api/games/{slug}/leaderboard?period=all\|week&limit=10` | – | Each player's best score, ranked (ties → earliest) |
| GET | `/api/players/me/scores` | Bearer JWT | Best score per game + 20 most recent scores |
| POST | `/api/games/{slug}/events` | optional | Record `{ sessionId, type: start\|progress\|finish\|quit, step? }` → 202 |
| GET | `/api/games/{slug}/stats?days=30` | – | Sessions, completion rate, avg session length, unique players, plays per day, drop-off funnel (1–365 days) |

The weekly leaderboard covers the current calendar week (Monday 00:00 UTC onward). Usernames are case-insensitive.

Analytics events work for anonymous players too; a bearer token links them to the player. A play session is all events with the same `sessionId` (a UUID the game generates). `progress` events carry the level/stage reached and drive the funnel. Events are limited to `EVENTS_MAX_PER_MINUTE` per client IP.

Score submissions are checked server-side. A score must reference a play session whose `start` event the server recorded; the server measures the session length itself (the client never reports a duration), and each session can be scored once (409). The score is then checked against the game's max score, minimum session length and max points-per-second rate (422 if violated). Each player is limited to `SCORES_MAX_PER_MINUTE` submissions per minute (429 with `Retry-After`).

## Data retention

Each play stores only a handful of small rows (≈0.9 KB): the session's `start`, its `progress` steps and `finish`/`quit`, with no IP address or device data. To keep the database from growing forever:

- **One row per session event.** A unique constraint on (session, type, step) with `INSERT … ON CONFLICT DO NOTHING` makes resent events no-ops, so a script can't flood the table by repeating events.
- **Raw events for 90 days** (`EVENTS_RETENTION_DAYS`). A scheduled job (`EventRetentionService`, shortly after startup and every 6 h, so it also runs on free hosting that sleeps) rolls older sessions into `daily_game_stats` / `daily_funnel_stats` and deletes their raw events.
- **Stats stay exact.** Whole sessions move at once and every rollup column is a count or a sum, so stats = rollups + raw events, before, during and after a cleanup (`EventRetentionIntegrationTest` asserts identical stats). Distinct players can't be summed across days, so `uniquePlayers` is `null` for ranges that reach into rolled-up days.
- **Safe to run anywhere.** Batches of 5,000 sessions, each summarise-and-delete in one transaction, guarded by a Postgres advisory lock so parallel instances never double count.

A year of demo data shrinks from ~61k raw events to ~19k events + ~4k rollup rows (<1 MB), while the dashboard still shows the full year.

## Security

| Threat | Protection |
|--------|------------|
| Forged or tampered tokens | HS256-signed JWTs; signature, expiry and issuer verified on every request. `alg: none`, edited payloads and other secrets are rejected (tested in `FakeRequestsTest`) |
| Faked scores (DevTools, extensions, scripts) | Server-measured session time, one score per session, per-game plausibility limits, per-player rate limit. The player always comes from the token, never the request body |
| Brute-force logins / bulk sign-ups | Per-IP limits on logins (`AUTH_MAX_LOGINS_PER_MINUTE`) and registrations; same response and timing for unknown users and wrong passwords |
| Request floods | `RequestGuardFilter`: per-IP cap on all `/api` requests (`API_MAX_REQUESTS_PER_MINUTE`), 16 KB body limit, bodies without a length refused. Spoofed `X-Forwarded-For` entries are ignored (only the hop added by the trusted proxy counts) |
| Cross-site requests | CORS allows only the listed front-end origins (`CORS_ALLOWED_ORIGINS`, `*` refused), GET/POST only. No cookies are used, so there is nothing for CSRF to ride on |
| XSS | React escapes output; the games escape API text before using `innerHTML`; no inline scripts, so a strict CSP can be applied |
| Passwords | BCrypt; byte-length validated (BCrypt's 72-byte limit) |
| Information leaks | RFC 9457 error bodies without stack traces or exception names; security headers (`nosniff`, `X-Frame-Options: DENY`, `no-store`) |
| Secrets | Only in `.env` / the host's environment; `.env` is gitignored. Dependabot watches dependencies |

The client is never trusted: anything a browser can send, a script can send too, so every rule is enforced by the API.

Errors use RFC 9457 problem-detail JSON (`{ status, title, detail, errors? }`).
