# CLAUDE.md

Guidance for Claude Code when working in this repo.

## Project

PlayStats is a portfolio full-stack app: a Spring Boot backend, a React dashboard and HTML5 games, with leaderboards and gameplay analytics.

## Workflow

- Work step by step. Propose each step, wait for approval, then implement.
- Commit only when asked.
- Never commit secrets. Real values live in `.env` (gitignored); keep `.env.example` in sync with placeholder values whenever a new variable is added.

## Layout

- `backend/`: Spring Boot 4, Java 21, Gradle (Kotlin DSL), PostgreSQL + Flyway
- `dashboard/`: React + Vite + TypeScript
- `games/`: static HTML5 games
- `docs/`: public docs; `docs/private/` is gitignored

## Conventions

- Backend config comes from environment variables (`${VAR}` in `application.yml`), never hard-coded secrets.
- Every DB schema change goes through a new Flyway migration; never edit an applied one.
- Add tests for new endpoints.
