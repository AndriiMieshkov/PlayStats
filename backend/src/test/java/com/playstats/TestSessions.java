package com.playstats;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;

/** Test helper: records a play session's start event directly, backdated so tests don't have to wait. */
public final class TestSessions {

	private TestSessions() {
	}

	/** Starts a session for {@code playerId} (null = anonymous) that began {@code ago} before now. */
	public static UUID startedAgo(JdbcTemplate jdbc, String game, Long playerId, Duration ago) {
		UUID sessionId = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO events (game_id, player_id, session_id, type, created_at)
				SELECT id, ?, ?, 'start', ? FROM games WHERE slug = ?
				""", playerId, sessionId, Timestamp.from(Instant.now().minus(ago)), game);
		return sessionId;
	}

}
