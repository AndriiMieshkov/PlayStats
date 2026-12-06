CREATE TABLE players (
    id            BIGSERIAL    PRIMARY KEY,
    username      VARCHAR(32)  NOT NULL,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_players_username UNIQUE (username),
    CONSTRAINT uq_players_email UNIQUE (email)
);
