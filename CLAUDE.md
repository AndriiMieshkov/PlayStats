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

- `backend/`: Spring Boot 4, Java 21 (Gradle toolchain), Gradle Kotlin DSL, PostgreSQL 18 (same as Neon) + Flyway
- `dashboard/`: React 19 + Vite + TypeScript, Recharts, Vitest; reads `VITE_*` from the root `.env` (`envDir: '..'`)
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

Dashboard: `cd dashboard && npm run dev` → http://localhost:5173 (`npm test`, `npm run lint`, `npm run build`)

Games: `python3 -m http.server 5500 -d games` → http://localhost:5500 (`cd games && npm test` for unit tests)

Swagger UI: http://localhost:8080/swagger-ui.html

Deploy: see `docs/DEPLOY.md`. `render.yaml` + `backend/Dockerfile` (API on Render), `games/vercel.json` + `dashboard/vercel.json` (Vercel, strict CSP). Games build: `PLAYSTATS_API_URL=https://… npm run build` in `games/`. Security smoke test against any API: `scripts/security-smoke-test.sh <api-url> <allowed-origin>`.

CI: `.github/workflows/` has one workflow per app (`backend.yml`, `dashboard.yml`, `games.yml`), each triggered by changes to its folder. Dependabot is configured in `.github/dependabot.yml`.

## Conventions

- Config comes from environment variables (`${VAR:default}` in `application.yml`); typed settings use `@ConfigurationProperties` records.
- Database: local dev uses Docker via `DB_URL`. Neon (project `icy-frost-14776837`, linked in `.neon`) is used when `DB_URL` is unset: `config/DatabaseUrlEnvironmentPostProcessor` converts `DATABASE_URL_UNPOOLED`/`DATABASE_URL` to JDBC. Never print values from `.env`.
- Schema changes go through a new Flyway migration (`V<n>__description.sql`); never edit an applied one. Hibernate runs with `ddl-auto: validate`.
- Simple CRUD uses Spring Data JPA; aggregate/reporting queries use `JdbcClient` with plain SQL.
- Errors are RFC 9457 `ProblemDetail` JSON, mapped in `common/GlobalExceptionHandler`. Throw `NotFoundException`, `ConflictException`, `RateLimitExceededException` etc. instead of building responses in controllers.
- New public endpoints must be added to the `permitAll` list in `config/SecurityConfig`; everything else requires a JWT. The player id is the JWT `sub` claim (`@AuthenticationPrincipal Jwt jwt`).
- Document new endpoints with `@Tag`/`@Operation`/`@ApiResponse`; protected ones get `@SecurityRequirement(name = BEARER_AUTH)`.
- Tests: annotate integration tests with `@IntegrationTest` (shared Spring context + Testcontainers Postgres) so the context is cached. Test settings live in `src/test/resources/application-test.yml`. The DB is shared between test classes, so use unique usernames (`TestAuth.registerPlayer`) and clean up only the game a test owns.
- Every new endpoint gets tests for the success path and its error statuses.
- Games: game scoring must stay within the game's server-side plausibility limits (games table); change limits via a migration. Analytics calls must never break a game when the server is down.
- Dashboard charts follow the dataviz rules: chart colors live in `dashboard/src/theme.ts` (validated light + dark palettes), text never uses series colors, a legend for 2+ series, and a table view for chart data.
- Security: never trust the client. Player identity comes only from the JWT `sub`; scores need a `sessionId` whose `start` event the server recorded, and the server measures the duration. Per-IP limits live in `common/RequestGuardFilter` (all `/api`) plus endpoint limiters (`FixedWindowRateLimiter`); `common/ClientIpFilter` supplies the visitor IP behind proxies (`CLIENT_IP_HEADER`). Rate-limit tests call `RateLimitWindow.awaitFreshWindow()` first. New abuse cases get a test in `config/FakeRequestsTest`.
- Front ends: no inline `<script>` or `style=""` in HTML (keeps a strict CSP possible); escape any API text before `innerHTML`.
