# PlayStats

A mini-game platform with leaderboards and analytics. Players play small HTML5 games, scores and gameplay events go to a Java backend, and a dashboard shows the stats.

> 🚧 Work in progress

## Tech stack

| Layer | Tech |
|-------|------|
| Backend | Java 21, Spring Boot 3, Gradle, Spring Security (JWT) |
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

More setup steps will be added as the project grows.
