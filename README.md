# PlayStats

A mini-game platform with leaderboards and analytics. Players play small HTML5 games, scores and gameplay events go to a Java backend, and a dashboard shows the stats.

> 🚧 Work in progress

## Tech stack

| Layer | Tech |
|-------|------|
| Backend | Java 21, Spring Boot 4, Gradle, Spring Security (JWT) |
| Database | PostgreSQL, Flyway migrations |
| Dashboard | React, Vite, TypeScript |
| Games | HTML5 / JavaScript |
| Testing | JUnit 5, Testcontainers |
| DevOps | Docker, Docker Compose, GitHub Actions |
| Hosting | Render (API), Neon (DB), Vercel (frontend) |

## Features (planned)

- Player accounts with JWT auth
- Score submission with server-side validation (rate limits, plausibility checks)
- Global and weekly leaderboards
- Gameplay analytics (start / finish / drop-off funnel)
- Dashboard with plays per day, completion rate and top players
- OpenAPI / Swagger docs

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
docker compose up -d   # Postgres 17 on localhost:5432
```

### Backend

Requires a JDK 17+ to run Gradle. Java 21 is downloaded automatically by the Gradle toolchain.
The backend reads `../.env` automatically; Flyway applies migrations on startup.

```bash
cd backend
./gradlew test      # run tests (spins up a throwaway Postgres via Testcontainers)
./gradlew bootRun   # start API on http://localhost:8080 (change with SERVER_PORT in .env)
curl localhost:8080/api/health
```

## API

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/health` | – | Service status |
| POST | `/api/auth/register` | – | Create account → `{ token, expiresAt, player }` |
| POST | `/api/auth/login` | – | Log in with username + password → `{ token, expiresAt, player }` |
| GET | `/api/players/me` | Bearer JWT | Current player |
| GET | `/api/games` | – | List games |
| POST | `/api/games/{slug}/scores` | Bearer JWT | Submit `{ score, durationMs }` → saved score + `personalBest` |
| GET | `/api/games/{slug}/leaderboard?period=all\|week&limit=10` | – | Each player's best score, ranked (ties → earliest) |
| GET | `/api/players/me/scores` | Bearer JWT | Best score per game + 20 most recent scores |

The weekly leaderboard covers the current calendar week (Monday 00:00 UTC onward). Usernames are case-insensitive.

Score submissions are checked server-side: each game has a max score, a minimum session length and a max points-per-second rate (422 if violated), and each player is limited to `SCORES_MAX_PER_MINUTE` submissions per minute (429 with `Retry-After`).

Errors use RFC 9457 problem-detail JSON (`{ status, title, detail, errors? }`).
