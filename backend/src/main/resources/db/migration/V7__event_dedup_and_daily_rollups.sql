-- 1. At most one row per session event ------------------------------------------------------------------------
-- A session has one start, one finish/quit and one row per progress step. Without this, a script could resend the
-- same event endlessly and fill the database. Inserts use ON CONFLICT DO NOTHING, so resends are harmless no-ops.
DELETE FROM events a
USING events b
WHERE a.id > b.id
  AND a.session_id = b.session_id
  AND a.type = b.type
  AND a.step IS NOT DISTINCT FROM b.step;

-- NULLS NOT DISTINCT (Postgres 15+): start/finish/quit have step NULL and must still be unique per session
ALTER TABLE events ADD CONSTRAINT uq_events_session_event UNIQUE NULLS NOT DISTINCT (session_id, type, step);

-- The constraint's index starts with session_id, so it also serves session lookups
DROP INDEX idx_events_session;

-- 2. Daily rollups ---------------------------------------------------------------------------------------------
-- Raw events are kept for a retention window (EVENTS_RETENTION_DAYS). Older sessions are summarised into these
-- tables and then deleted, so the database stays small while long-range stats keep working. Every column is a
-- plain count or sum, which makes stats = rollups + remaining raw events exact at any moment.

CREATE TABLE daily_game_stats (
    game_id           BIGINT  NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    day               DATE    NOT NULL,                  -- UTC
    -- Events per day (plays-per-day chart), by the day each event happened
    start_events      INTEGER NOT NULL DEFAULT 0,
    finish_events     INTEGER NOT NULL DEFAULT 0,
    -- Session metrics, by the day the session started
    sessions          INTEGER NOT NULL DEFAULT 0,        -- sessions with a start event
    finished_sessions INTEGER NOT NULL DEFAULT 0,
    timed_sessions    INTEGER NOT NULL DEFAULT 0,        -- finished sessions with a measurable duration
    timed_duration_ms BIGINT  NOT NULL DEFAULT 0,        -- sum of their durations
    PRIMARY KEY (game_id, day)
);

-- Drop-off funnel: how many sessions that started on `day` reached at most `max_step` (0 = no progress event)
CREATE TABLE daily_funnel_stats (
    game_id  BIGINT  NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    day      DATE    NOT NULL,
    max_step INTEGER NOT NULL,
    sessions INTEGER NOT NULL,
    PRIMARY KEY (game_id, day, max_step)
);
