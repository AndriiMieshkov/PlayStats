-- OPTIONAL demo data for a fresh deployment, so the dashboard charts aren't empty.
-- Adds ~10,000 ANONYMOUS play sessions (no players, no scores) spread over the last year. Sessions older than the
-- retention window (EVENTS_RETENTION_DAYS, default 90) are rolled up into daily stats by the app within minutes.
-- Run once, e.g. in the Neon SQL Editor. To remove it later (this also removes real anonymous plays):
--   DELETE FROM events WHERE player_id IS NULL;

WITH days AS (
  SELECT g.id AS game_id, g.slug, d,
         -- weekly rhythm + growth over the year + noise
         greatest(3, round(8 + 5 * sin(d / 1.1) + (365 - d) * 0.03 + random() * 6))::int AS n
  FROM games g, generate_series(1, 365) d
  WHERE g.slug IN ('stack-tower', 'memory-flip')
),
sessions AS (
  SELECT game_id, slug, gen_random_uuid() AS sid, random() AS r,
         now() - (d || ' days')::interval - (random() * interval '20 hours') AS t0
  FROM days, LATERAL generate_series(1, days.n) n
),
reached AS (
  SELECT *,
         CASE WHEN slug = 'memory-flip' THEN least(8, floor(r * 9.5))::int ELSE floor(r * r * 7)::int END AS max_step
  FROM sessions
),
outcome AS (
  -- Memory Flip finishes only after all 8 pairs; Stack Tower ends in game over unless the player leaves
  SELECT *, CASE WHEN slug = 'memory-flip' THEN max_step = 8 ELSE random() > 0.12 END AS finished
  FROM reached
)
INSERT INTO events (game_id, session_id, type, step, created_at)
SELECT game_id, sid, 'start', NULL, t0 FROM outcome
UNION ALL
SELECT game_id, sid, 'progress', s, t0 + (s * interval '4 seconds') FROM outcome, generate_series(1, 8) s WHERE s <= max_step
UNION ALL
SELECT game_id, sid, CASE WHEN finished THEN 'finish' ELSE 'quit' END, NULL,
       t0 + ((max_step + 1) * interval '4 seconds') + random() * interval '20 seconds' FROM outcome;
