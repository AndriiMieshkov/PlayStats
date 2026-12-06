-- Scores are tied to the play session the server saw start, so the server (not the client) measures
-- how long the game took, and each session can be scored once. Older rows predate this and stay NULL.
ALTER TABLE scores ADD COLUMN session_id UUID;
CREATE UNIQUE INDEX uq_scores_session ON scores (session_id) WHERE session_id IS NOT NULL;

-- Looking up a session's start event when a score is submitted
CREATE INDEX idx_events_session ON events (session_id);
