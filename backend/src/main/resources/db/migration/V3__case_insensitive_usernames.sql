-- Usernames are unique regardless of case ("Alice" and "alice" are the same player).
ALTER TABLE players DROP CONSTRAINT uq_players_username;
CREATE UNIQUE INDEX uq_players_username_lower ON players (lower(username));
