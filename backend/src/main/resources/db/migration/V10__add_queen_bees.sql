-- Queen Bees (games/queen-bees): a logic puzzle. Place one queen bee per row, column and flower bed, with no
-- two queens touching (even diagonally). A run is 3 boards (6x6, 7x7, 8x8).
--
-- Unlike the other games the server owns the puzzle: it generates each board, checks the submitted solution
-- and times it, and computes the run's score (puzzle/QueenBeesService). The plausibility limits below are a
-- second line of defence: at most 1000 + 1500 + 2000 points, and each board takes at least 3 s.
INSERT INTO games (slug, name, description, max_score, min_duration_ms, max_score_per_second)
VALUES ('queen-bees', 'Queen Bees', 'One queen per row, column and flower bed, and no two queens may touch.',
        4500, 9000, 500);

-- Boards issued to a play session. The solution is not stored: a submission is checked against the rules, and
-- the generator guarantees exactly one solution.
CREATE TABLE puzzles (
    id         BIGSERIAL   PRIMARY KEY,
    session_id UUID        NOT NULL,
    board      SMALLINT    NOT NULL CHECK (board BETWEEN 1 AND 3),
    size       SMALLINT    NOT NULL CHECK (size BETWEEN 4 AND 12),
    -- Generator seed, so a board can be reproduced when debugging
    seed       BIGINT      NOT NULL,
    -- Flower bed of every cell, row by row, as letters A, B, C… (size * size characters)
    regions    VARCHAR(144) NOT NULL,
    attempts   SMALLINT    NOT NULL DEFAULT 0,
    issued_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    solved_at  TIMESTAMPTZ,
    points     INTEGER     CHECK (points >= 0),
    CONSTRAINT uq_puzzles_session_board UNIQUE (session_id, board),
    CONSTRAINT chk_puzzles_solved CHECK ((solved_at IS NULL) = (points IS NULL))
);

-- Cleanup of old boards (a session can only be scored within 24 h)
CREATE INDEX idx_puzzles_issued ON puzzles (issued_at);
