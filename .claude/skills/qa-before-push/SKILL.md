---
name: qa-before-push
description: Full QA and refactor pass for PlayStats before anything is pushed to GitHub (which deploys to Render and Vercel). Use before every push, and whenever the user says "QA", "check everything", "ready to push", "before pushing" or asks for a cleanup/refactor pass. Runs the automated checks, then a review for duplication, dead code, docs drift, security and UI regressions.
---

# QA and refactor before push

Pushing `main` deploys the API (Render), the games and the dashboard (Vercel) and runs DB migrations on Neon, so nothing goes out without this pass. Work through every section in order and report the outcome of each to the user.

## 1. Automated checks

```bash
scripts/qa.sh          # needs Docker running for the backend tests
```

It checks: no sensitive files or real `.env` secret values in git, `.env.example` lists every setting, applied Flyway migrations unchanged, no unused imports / debug output / TODOs, valid YAML/JSON/shell, games tests + production build, dashboard lint + tests + build, backend tests + 80 % coverage gate.

Fix every failure before going on; don't weaken a check to make it pass. If you add a new kind of check, add it to `scripts/qa.sh` and prove it fails on a planted problem.

## 2. Review the diff since the last push

```bash
git fetch origin && git diff --stat origin/main && git diff origin/main
```

Read every changed file and look for:

- **Duplication** across games/pages/services → extract a shared helper (e.g. `games/shared/game-page.js`, `common/` in the backend).
- **Dead code**: unused functions, constants, CSS, files, test helpers.
- **Names and comments** that no longer match what the code does.
- **Scope creep**: changes unrelated to the task → separate commit or drop.
- **Conventions** in `CLAUDE.md` (config via env, new migration per schema change, ProblemDetail errors, permitAll list, OpenAPI annotations, no inline scripts/styles, palette for sprites, interaction-only sounds).

## 3. Security

For any new or changed endpoint, filter, or game rule:

- Who can call it (JWT vs `permitAll`), and is the player id taken only from the token?
- Input validated (Bean Validation), size-limited, rate-limited where abuse is possible?
- Can a client fake it (scores, durations, events)? Add the case to `config/FakeRequestsTest`.
- New settings documented in `.env.example`; secrets never printed or committed.
- New front-end resources still allowed by the CSP in `games/vercel.json` / `dashboard/vercel.json`.

## 4. Behaviour in the browser

For any change to the games or dashboard, run them locally (`docker compose up -d`, backend `./gradlew bootRun`, `python3 -m http.server 5500 -d games`, dashboard `npm run dev`) and check with Claude in Chrome:

- Each changed game played to the end: result overlay, score saved, leaderboard updates, no console errors.
- Changed pages at 320, 375, 768 and 1440 px: no horizontal scroll, nothing overflowing, tap targets ≥ 24 px.
- The local dev server caches modules: refresh changed files with `fetch(path, { cache: 'reload' })` and use a new `?query` on navigation, or results come from stale code.

## 5. Docs

Update what the change affects: `README.md` (API table, games, security, retention), `games/README.md`, `docs/DEPLOY.md`, `docs/PLAN.md`, `CLAUDE.md`, screenshots in `docs/screenshots/`.

## 6. Commit and push

- Re-run `scripts/qa.sh` after the fixes.
- Commit with a descriptive message, authored by the user only (no Claude trailer). Check `.env`, `.neon` and `docs/private/` are not staged.
- The user pushes with `bash docs/private/push-to-github.sh`, which runs `scripts/qa.sh` again and refuses to push on failure.

Report to the user: each section's result, what was fixed or refactored, and anything left for them to decide.
