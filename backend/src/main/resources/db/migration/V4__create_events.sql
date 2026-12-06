-- Gameplay analytics events. One play session = all events sharing a session_id.
CREATE TABLE events (
    id         BIGSERIAL   PRIMARY KEY,
    game_id    BIGINT      NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    -- NULL for anonymous players; kept when the account is deleted so stats stay stable
    player_id  BIGINT      REFERENCES players (id) ON DELETE SET NULL,
    session_id UUID        NOT NULL,
    type       VARCHAR(16) NOT NULL CHECK (type IN ('start', 'progress', 'finish', 'quit')),
    -- Level/stage reached; only set on 'progress' events
    step       INTEGER     CHECK (step BETWEEN 1 AND 1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_events_step CHECK ((type = 'progress') = (step IS NOT NULL))
);

-- Stats queries always filter by game and time window
CREATE INDEX idx_events_game_created ON events (game_id, created_at);
