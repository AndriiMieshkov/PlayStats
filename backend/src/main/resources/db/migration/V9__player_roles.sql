-- Roles for authorization: PLAYER (everyone) or ADMIN (moderation endpoints, metrics).
-- Admins are promoted at startup from ADMIN_USERNAMES (see admin/AdminBootstrap); the role travels in the JWT.
ALTER TABLE players
    ADD COLUMN role VARCHAR(16) NOT NULL DEFAULT 'PLAYER'
        CONSTRAINT players_role_check CHECK (role IN ('PLAYER', 'ADMIN'));
