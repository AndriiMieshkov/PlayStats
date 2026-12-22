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
| 🛡️ Admin panel | https://playstats-dashboard.vercel.app/admin (accounts with the admin role only; screenshot below) |

The API runs on a free plan that sleeps when idle, so the first request can take up to a minute ("Waking the server…").

![Dodge Runner: a beetle jumps mushrooms and collects pollen in a pixel garden at dusk](docs/screenshots/dodge-runner.gif)

*Dodge Runner, played by the autopilot that also proves every course can be survived.*

| Arcade | Dashboard |
|---|---|
| ![Arcade home page with an animated pixel garden](docs/screenshots/arcade.jpg) | ![Dashboard overview of all games in the dark theme](docs/screenshots/dashboard.jpg) |

| Queen Bees | Hive Mind |
|---|---|
| ![Queen Bees: a server-generated 8×8 board with queens and marks](docs/screenshots/queen-bees.jpg) | ![Hive Mind: bees of both hives over a meadow with report markers](docs/screenshots/hive-mind.jpg) |

| Stack Tower | Memory Flip |
|---|---|
| ![Stack Tower: a bee carries a hive box over the tower](docs/screenshots/stack-tower.jpg) | ![Memory Flip: a matched pair of coins sparkles](docs/screenshots/memory-flip.jpg) |

The dashboard also has a [light theme](docs/screenshots/dashboard-light.jpg). Much of the activity on the live site comes from demo bots that play the real games at human speed.

**Admin panel:** server counters (accepted scores, rejected cheats by reason, rate-limit hits), database totals, open live streams and recent scores with their pace against the game's limit. Suspiciously fast scores are flagged, and removing one takes two clicks and writes an audit log line.

![Admin panel with counters and recent scores, one flagged for review](docs/screenshots/admin.jpg)

Deployment: [docs/DEPLOY.md](docs/DEPLOY.md) (Render + Neon + Vercel, all free tier).

## Tech stack

| Layer | Tech |
|-------|------|
| Backend | Java 21, Spring Boot 4, Gradle, Spring Security (JWT) |
| Database | PostgreSQL, Flyway migrations |
| Dashboard | React 19, Vite, TypeScript, Recharts |
| Games | HTML5 canvas, vanilla JS modules, Aseprite pixel art, Web Audio synth |
| Testing | JUnit 5, Testcontainers, Vitest, Testing Library, Node's test runner |
| Observability | Spring Boot Actuator, Micrometer + Prometheus, structured JSON logs (ECS) with request ids |
| DevOps | Docker, Docker Compose, GitHub Actions |
| Hosting | Render (API, Docker), Neon (Postgres), Vercel (games, dashboard) |

## Games

| Game | Idea |
|------|------|
| **Dodge Runner** | An endless runner: a beetle jumps and slides through a parallax garden from dusk to dawn. Courses come from a seeded generator, and an autopilot in the tests proves they can always be survived. |
| **Queen Bees** | A logic puzzle (one-star Star Battle): one queen per row, column and flower bed, none touching. **The server generates every board** with exactly one solution (plant a solution, grow regions around it, then repair regions until a backtracking solver finds no second solution), checks and times each answer, and computes the score; the answer never reaches the browser. 3 boards per run: 6×6, 7×7, 8×8. |
| **Hive Mind** | Out-forage a rival hive driven by the **Bees Algorithm** (Pham et al., 2005): scouts, elite/selected sites, neighbourhood shrinking and site abandonment on a meadow that depletes as bees harvest it and keeps blooming new patches. **A fair fight:** the flowers are hidden, both hives see only what bees report, both fly at the same time and both watch each other's bees. Balance is tested with simulated players: random tapping wins ~4%, a sensible search ~40%, careful play ~70%. A toggle draws the algorithm's search areas live. |
| **Stack Tower** | Timing game: a bee carries hive boxes over the tower and you drop them; overhangs are sawn off, perfect drops build a combo. |
| **Memory Flip** | Find 8 pairs fast with few misses. |

All five are vanilla JS on a small pixel canvas with Aseprite pixel art and synthesised 8-bit sounds (no engine, no audio files).

## Features

- Player accounts with JWT auth and roles (player / admin)
- Score submission with server-side validation (rate limits, plausibility checks)
- **Server-authoritative puzzle game:** boards generated on the server with a guaranteed unique solution; the server checks, times and scores them
- Global and weekly leaderboards
- Gameplay analytics (start / finish / drop-off funnel) with data retention
- Dashboard that opens on an overview of all games, with a page per game: plays per day, completion rate, drop-off funnel, top players and a live activity feed
- **Live updates** over Server-Sent Events: leaderboards and dashboard stats refresh the moment someone plays
- **Accessible and responsive:** labelled controls, keyboard play, reduced motion respected, light and dark dashboard, no sideways scrolling from 320 px up
- **Admin panel** for moderation (remove cheated scores) and server metrics
- **Production readiness:** Prometheus metrics, JSON logs with request ids, audit log, health checks
- OpenAPI / Swagger docs

## How it works

```mermaid
flowchart LR
  subgraph Vercel
    G["Games<br/>HTML5 canvas, ES modules"]
    D["Dashboard + /admin<br/>React, TypeScript"]
  end
  subgraph Render
    A["Spring Boot API"]
  end
  DB[("Neon Postgres<br/>Flyway migrations")]
  G -- "events, scores (JWT)" --> A
  D -- "stats, leaderboards,<br/>admin (JWT + ADMIN role)" --> A
  A -- "live updates (SSE)" --> G
  A -- "live updates (SSE)" --> D
  A <--> DB
```

**A scored game, end to end.** The browser never says how long a game took, so a faked request can't claim a long, slow game:

```mermaid
sequenceDiagram
  participant G as Game (browser)
  participant A as API
  participant DB as Postgres
  participant V as Live viewers
  G->>A: POST /events {sessionId, type: start}
  A->>DB: store start event (server time)
  Note over G: player plays
  G->>A: POST /events {type: finish}
  G->>A: POST /scores {score, sessionId} + JWT
  A->>DB: find this player's start event
  A->>A: duration = now − start, check max score,<br/>min duration and points per second
  A->>DB: save score (unique per session)
  A-->>V: after commit: SSE "score" event
```

**Request pipeline** (each step is a class you can open): `ClientIpFilter` (visitor IP behind Cloudflare) → `RequestLoggingFilter` (request id, one log line per request) → CORS → `RequestGuardFilter` (per-IP rate limit, body size) → JWT check + roles → controller → service (business rules, endpoint limits) → repository → `GlobalExceptionHandler` (RFC 9457 errors).

### Design decisions

| Decision | Why | Trade-off |
|---|---|---|
| **The server measures play time** from the `start` event it stored | Anything a browser sends can be forged, so duration, player id and timing never come from the request | A patient cheater can still play slowly and submit a plausible score; limits make cheating bounded, and the admin panel flags scores close to the limit |
| **Queen Bees is played against the server**: it issues each board, keeps the answer, checks and times solutions and computes the score (`ScoreVerifier`) | For a puzzle, plausibility limits aren't enough: a typed-in score would look like a fast solve. Now a score can only come from boards the server saw solved, and reloading returns the same board with the same clock | Needs the server to play (other games work offline); a script that solves boards and waits like a person can still score well, which is true of any puzzle site |
| **Stats = daily rollups + recent raw events** | The database stays small (raw events kept 90 days) while every number stays exact, because rollup columns are only counts and sums | Distinct players can't be added across days, so that tile is blank for ranges that reach rolled-up days |
| **JPA for CRUD, plain SQL (`JdbcClient`) for reporting** | Leaderboards and stats need `DISTINCT ON`, `FILTER` and CTEs, which are clearer in SQL than in an ORM | Two data-access styles, each used where it fits |
| **Server-Sent Events, not WebSockets** for live updates | Traffic is one way (server → browser); SSE is plain HTTP, passes proxies and CORS like any GET, and `EventSource` reconnects by itself (the clients also retry when the server refuses a stream). Events go out after the database commit, from a background thread, so a slow viewer never delays a score | Subscribers live in memory, so it works for one API instance; several instances would need a shared channel such as Postgres `LISTEN/NOTIFY` |
| **In-memory fixed-window rate limits** | Simple, fast and enough for one instance on a free plan | Counters reset on restart and aren't shared between instances (Redis would be the next step) |
| **Roles in the signed JWT; admins named in `ADMIN_USERNAMES`** | No endpoint can grant a role, so a player account has no path to admin, and the admin list lives in the host's environment, not in Git | A role change takes effect at the next login (tokens last 60 minutes) |
| **Metrics as Micrometer counters** | One source for both the admin panel and Prometheus (`/actuator/prometheus`) | Counters restart with the server; the panel says "since the server started" |

## Project structure

```
backend/     Spring Boot API
dashboard/   React dashboard
games/       HTML5 games
docs/        Roadmap, deployment guide, screenshots, demo data
scripts/     QA checks and a security smoke test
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
npm start --prefix games               # http://localhost:5500 (backend must be running)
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
| POST | `/api/games/queen-bees/sessions/{sessionId}/boards/{n}` | optional | Board n (1–3) of the run: `{ board, boards, size, regions }`, never the solution. Board n needs board n−1 solved; asking again returns the same board |
| POST | `/api/games/queen-bees/sessions/{sessionId}/boards/{n}/solution` | optional | Submit `{ queens }` (column per row) → `{ points, timeMs, totalPoints, runComplete }`; 422 if wrong or faster than 3 s, 409 after 10 wrong answers |
| GET | `/api/games/{slug}/stats?days=30` | – | Sessions, completion rate, avg session length, unique players, plays per day, drop-off funnel (1–365 days) |
| GET | `/api/games/{slug}/live` | – | Server-Sent Events: `score` {username, score}, `activity` {type}, `leaderboard` {} (≤ 5 open streams per IP) |
| GET | `/api/admin/overview` | Admin | Totals, open live streams, counters since start: accepted scores, rejected scores per reason, rate-limit hits |
| GET | `/api/admin/scores?game=&limit=50` | Admin | Recent scores with `pace` (points per second as a share of the game's limit) |
| DELETE | `/api/admin/scores/{id}` | Admin | Remove a score (audit-logged) → 204 |
| DELETE | `/api/admin/players/{id}/scores` | Admin | Remove all scores of a player (audit-logged) → `{ removed }` |
| GET | `/actuator/health` | – | Health check used by Render |
| GET | `/actuator/prometheus`, `/actuator/metrics` | Admin | Metrics for monitoring |

The weekly leaderboard covers the current calendar week (Monday 00:00 UTC onward). Usernames are case-insensitive.

Analytics events work for anonymous players too; a bearer token links them to the player. A play session is all events with the same `sessionId` (a UUID the game generates). `progress` events carry the level/stage reached and drive the funnel. Events are limited to `EVENTS_MAX_PER_MINUTE` per client IP.

Score submissions are checked server-side. A score must reference a play session whose `start` event the server recorded; the server measures the session length itself (the client never reports a duration), and each session can be scored once (409). The score is then checked against the game's max score, minimum session length and max points-per-second rate (422 if violated). Each player is limited to `SCORES_MAX_PER_MINUTE` submissions per minute (429 with `Retry-After`). For Queen Bees the score must also equal the points of the boards the server saw solved in that session (422 otherwise).

## Data retention

Each play stores only a handful of small rows (≈0.9 KB): the session's `start`, its `progress` steps and `finish`/`quit`, with no IP address or device data. To keep the database from growing forever:

- **One row per session event.** A unique constraint on (session, type, step) with `INSERT … ON CONFLICT DO NOTHING` makes resent events no-ops, so a script can't flood the table by repeating events.
- **Raw events for 90 days** (`EVENTS_RETENTION_DAYS`). A scheduled job (`EventRetentionService`, shortly after startup and every 6 h, so it also runs on free hosting that sleeps) rolls older sessions into `daily_game_stats` / `daily_funnel_stats` and deletes their raw events.
- **Stats stay exact.** Whole sessions move at once and every rollup column is a count or a sum, so stats = rollups + raw events, before, during and after a cleanup (`EventRetentionIntegrationTest` asserts identical stats). Distinct players can't be summed across days, so `uniquePlayers` is `null` for ranges that reach into rolled-up days.
- **Safe to run anywhere.** Batches of 5,000 sessions, each summarise-and-delete in one transaction, guarded by a Postgres advisory lock so parallel instances never double count.

Queen Bees boards are deleted 2 days after they were issued (a run can only be scored within 24 h).

A year of demo data shrinks from ~61k raw events to ~19k events + ~4k rollup rows (<1 MB), while the dashboard still shows the full year.

## Production readiness

- **Metrics** (Micrometer, Prometheus format at `/actuator/prometheus`, admin only): `playstats_scores_accepted_total{game}`, `playstats_scores_rejected_total{game,reason}` (`no_session`, `expired`, `over_max`, `too_short`, `too_fast`, `unsolved`, `mismatch`, `duplicate`), `playstats_puzzles_total{outcome}` (Queen Bees boards `issued`, `solved`, `wrong`, `too_fast`), `playstats_rate_limited_total{limiter}`, `playstats_live_connections`, plus Spring's JVM, HTTP and connection-pool metrics.
- **Structured logs:** with `LOG_FORMAT=ecs` (set on Render) every line is a JSON object. Each request gets an id (`X-Request-Id`, kept from the edge when well formed, otherwise generated), which is in the response header and on every log line written for that request. One line per API request records method, path, status and duration. Client IPs are not logged.
- **Audit log:** moderation actions go to the `com.playstats.audit` logger with the admin, score, player and game as fields.
- **Admin role:** `ADMIN_USERNAMES` (comma-separated) promotes those accounts at startup. Register the account first, then set the variable; Render restarts the service when it changes. The admin logs in at `/admin` on the dashboard; the token is kept in memory only.
- **Health:** `/api/health` and `/actuator/health` (Render's health check), Flyway migrations on startup, Hibernate schema validation.

## Security

| Threat | Protection |
|--------|------------|
| Forged or tampered tokens | HS256-signed JWTs; signature, expiry and issuer verified on every request. `alg: none`, edited payloads and other secrets are rejected (tested in `FakeRequestsTest`) |
| Faked scores (DevTools, extensions, scripts) | Server-measured session time, one score per session, per-game plausibility limits, per-player rate limit. The player always comes from the token, never the request body |
| Faked puzzle results | Queen Bees boards come from the server, which keeps the answer: scores must match the boards it saw solved, a reload returns the same board and clock, wrong answers are capped at 10 per board and a solve under 3 s is refused |
| Brute-force logins / bulk sign-ups | Per-IP limits on logins (`AUTH_MAX_LOGINS_PER_MINUTE`) and registrations; same response and timing for unknown users and wrong passwords |
| Request floods | `RequestGuardFilter`: per-IP cap on all `/api` requests (`API_MAX_REQUESTS_PER_MINUTE`), 16 KB body limit, bodies without a length refused. Spoofed `X-Forwarded-For` entries are ignored (only the hop added by the trusted proxy counts) |
| Cross-site requests | CORS allows only the listed front-end origins (`CORS_ALLOWED_ORIGINS`, `*` refused), GET/POST plus DELETE for admin moderation. No cookies are used, so there is nothing for CSRF to ride on |
| Privilege escalation | Admin endpoints and metrics need the `ADMIN` role from the signed token; no API grants roles (admins come from `ADMIN_USERNAMES` in the host's environment). Tested: players get 403 |
| Connection exhaustion | Live streams are capped at 200 in total and 5 per IP (429), time out after 15 minutes, and dead connections are dropped on the next send. Pages reload the leaderboard at most once a second and stats every 3 s however many events arrive, so spammed events can't turn viewers into a request flood |
| Data leaks via live updates | Events carry only what leaderboards already show (username, score) or a bare event type; never session ids (which could be scored), emails or player ids. Tested |
| XSS | React escapes output; the games escape API text before using `innerHTML`; no inline scripts, so a strict CSP can be applied |
| Passwords | BCrypt; byte-length validated (BCrypt's 72-byte limit) |
| Information leaks | RFC 9457 error bodies without stack traces or exception names; security headers (`nosniff`, `X-Frame-Options: DENY`, `no-store`) |
| Secrets | Only in `.env` / the host's environment; `.env` is gitignored. Dependabot watches dependencies |

The client is never trusted: anything a browser can send, a script can send too, so every rule is enforced by the API.

Errors use RFC 9457 problem-detail JSON (`{ status, title, detail, errors? }`).
