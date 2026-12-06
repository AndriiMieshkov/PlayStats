CREATE TABLE games (
    id                   BIGSERIAL     PRIMARY KEY,
    slug                 VARCHAR(32)   NOT NULL,
    name                 VARCHAR(64)   NOT NULL,
    description          VARCHAR(255)  NOT NULL,
    -- Plausibility limits used to reject obviously faked scores
    max_score            INTEGER       NOT NULL CHECK (max_score > 0),
    min_duration_ms      INTEGER       NOT NULL CHECK (min_duration_ms >= 0),
    max_score_per_second NUMERIC(10, 2) NOT NULL CHECK (max_score_per_second > 0),
    created_at           TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT uq_games_slug UNIQUE (slug)
);

CREATE TABLE scores (
    id          BIGSERIAL   PRIMARY KEY,
    player_id   BIGINT      NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    game_id     BIGINT      NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    score       INTEGER     NOT NULL CHECK (score >= 0),
    duration_ms INTEGER     NOT NULL CHECK (duration_ms > 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Leaderboards: top scores per game, all-time and within a time window
CREATE INDEX idx_scores_game_score ON scores (game_id, score DESC);
CREATE INDEX idx_scores_game_created ON scores (game_id, created_at);
-- Rate limiting and personal bests
CREATE INDEX idx_scores_player_created ON scores (player_id, created_at);

INSERT INTO games (slug, name, description, max_score, min_duration_ms, max_score_per_second) VALUES
    ('stack-tower',  'Stack Tower',  'Tap at the right moment to stack blocks as high as you can.', 1000,   3000,  5),
    ('memory-flip',  'Memory Flip',  'Flip cards and match all the pairs as fast as possible.',     10000,  10000, 200),
    ('dodge-runner', 'Dodge Runner', 'Run, jump and dodge obstacles for as long as you survive.',   100000, 2000,  100);
