# Roadmap

| # | Step | Status |
|---|------|--------|
| 0 | Repo foundation: git, .gitignore, .env.example, README | ✅ |
| 1 | Backend scaffold: Spring Boot 4, Gradle, `/api/health` | ✅ |
| 2 | Local DB: Docker Compose Postgres, Flyway, `players` table | ✅ |
| 3 | Auth: register/login, BCrypt, JWT | ✅ |
| 4 | Games + score submission with validation | ✅ |
| 5 | Leaderboards: global and weekly | ✅ |
| 6 | Analytics events and aggregation | ✅ |
| 7 | Tests (JUnit, Testcontainers) + OpenAPI + coverage | ✅ |
| 8 | CI: GitHub Actions | ✅ |
| 9 | Games: Stack Tower + Memory Flip (original pixel art), JS SDK | ✅ |
| 10 | Dashboard: React + Vite + TS, Recharts, stat tiles, funnel, leaderboard | ✅ |
| 11 | Deploy: Dockerfile, Render, Neon, Vercel | ✅ |
| 12 | Aseprite art pipeline; Memory Flip art upgrade (16×16 icons, cards, sparkle) | ✅ |
| 13 | Hive Mind: Bees Algorithm rival, bee art, synth sounds (V8) | ✅ |
| 14 | README "How it works" (diagrams, design decisions); live updates over SSE (games + dashboard feed); production readiness: roles (V9), admin panel, Prometheus metrics, JSON logs with request ids, audit log | ✅ |
| 15 | Queen Bees: server-generated logic puzzles with a unique solution (generator + solver), boards checked, timed and scored by the server (V10, `ScoreVerifier`); responsive fix for short landscape screens | ✅ |
| 16 | Hive Mind redesign: hidden flowers and report markers, both hives fly at once and watch each other, patches bloom during the week; balance tests with simulated players | ✅ |
| 17 | Design upgrade: shared logo and type, arcade home page with an animated pixel garden and live game previews | ✅ |
| 18 | Dodge Runner: seeded endless course with an autopilot that proves it can be survived, parallax garden from dusk to dawn | ✅ |
| 19 | Older games: a demo game behind every start card, count-up result cards, smoother motion; Stack Tower redrawn (a bee stacks hive boxes from the garden to the stars) | ✅ |
| 20 | Dashboard redesign: opens on an all-games overview, a page per game with art and a Play link, arcade look in light and dark, chart palette revalidated | ✅ |
| 21 | Finish: accessibility audit, charts loaded after the page, link previews, shared helpers merged, new screenshots and gameplay GIF | ✅ |

QA pass before deploy: security review and fixes, anti-cheat play sessions, request guard, CORS tightening, fake-request tests, responsive check on 320–1440 px (incl. landscape phones), component and game-logic tests.

Data retention: deduplicated events (V7), daily rollups for sessions older than 90 days, scheduled cleanup, 1-year dashboard range.
