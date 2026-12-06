# CLAUDE.md

Guidance for Claude Code when working in this repo.

## Project

PlayStats is a portfolio full-stack app: a Spring Boot backend, a React dashboard and HTML5 games, with leaderboards and gameplay analytics. Roadmap and progress: `docs/PLAN.md`.

## Workflow

- Work step by step. Propose each step, wait for approval, then implement.
- Commit only when asked. Before committing, check that `.env` and `docs/private/` are not staged.
- Never commit secrets. Real values live in `.env` (gitignored); keep `.env.example` in sync with placeholder values whenever a new variable is added.
- After finishing a step, update `docs/PLAN.md` and the README API table.

## Layout

- `backend/`: Spring Boot 4, Java 21 (Gradle toolchain), Gradle Kotlin DSL, PostgreSQL 17 + Flyway
- `dashboard/`: React + Vite + TypeScript (not started)
- `games/`: static HTML5 pixel games (no build step, ES modules) + `shared/playstats-sdk.js`; see `games/README.md`
- `docs/`: public docs; `docs/private/` is gitignored
- `docker-compose.yml`: local Postgres, reads `.env`

Backend packages (`backend/src/main/java/com/playstats/`), one per feature:
`auth` (register/login, JWT), `player`, `game`, `score`, `leaderboard`, `analytics` (events + stats), `health`,
`config` (security, OpenAPI), `common` (exceptions, error handler, rate limiter).

## Commands

```bash
docker compose up -d                  # local Postgres (from repo root)
cd backend
./gradlew bootRun                     # API on :8080, reads ../.env
./gradlew test                        # needs Docker running (Testcontainers)
./gradlew check                       # tests + 80% line-coverage gate (JaCoCo)
```

Games: `python3 -m http.server 5500 -d games` → http://localhost:5500

Swagger UI: http://localhost:8080/swagger-ui.html

CI: `.github/workflows/backend.yml` runs `./gradlew check` on pushes/PRs touching `backend/`.

## Conventions

- Config comes from environment variables (`${VAR:default}` in `application.yml`); typed settings use `@ConfigurationProperties` records.
- Schema changes go through a new Flyway migration (`V<n>__description.sql`); never edit an applied one. Hibernate runs with `ddl-auto: validate`.
- Simple CRUD uses Spring Data JPA; aggregate/reporting queries use `JdbcClient` with plain SQL.
- Errors are RFC 9457 `ProblemDetail` JSON, mapped in `common/GlobalExceptionHandler`. Throw `NotFoundException`, `ConflictException`, `RateLimitExceededException` etc. instead of building responses in controllers.
- New public endpoints must be added to the `permitAll` list in `config/SecurityConfig`; everything else requires a JWT. The player id is the JWT `sub` claim (`@AuthenticationPrincipal Jwt jwt`).
- Document new endpoints with `@Tag`/`@Operation`/`@ApiResponse`; protected ones get `@SecurityRequirement(name = BEARER_AUTH)`.
- Tests: annotate integration tests with `@IntegrationTest` (shared Spring context + Testcontainers Postgres) so the context is cached. Test settings live in `src/test/resources/application-test.yml`. The DB is shared between test classes, so use unique usernames (`TestAuth.registerPlayer`) and clean up only the game a test owns.
- Every new endpoint gets tests for the success path and its error statuses.
- Games: game scoring must stay within the game's server-side plausibility limits (games table); change limits via a migration. Analytics calls must never break a game when the server is down.
