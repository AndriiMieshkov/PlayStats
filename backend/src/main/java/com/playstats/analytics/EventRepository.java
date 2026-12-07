package com.playstats.analytics;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface EventRepository extends JpaRepository<Event, Long> {

	/**
	 * When the play session started, as recorded by the server. The start event must belong to the game and
	 * to this player, or be anonymous (the player may log in after starting).
	 */
	@Query("""
			SELECT min(e.createdAt) FROM Event e
			WHERE e.sessionId = :sessionId AND e.game.id = :gameId AND e.type = 'start'
			  AND (e.player IS NULL OR e.player.id = :playerId)
			""")
	Optional<Instant> findSessionStart(UUID sessionId, Long gameId, Long playerId);

	/**
	 * Records an event unless the session already has it (same type and step), so resent events are no-ops.
	 * @return 1 if inserted, 0 if it was a duplicate
	 */
	@Modifying
	@Query(value = """
			INSERT INTO events (game_id, player_id, session_id, type, step)
			VALUES (:gameId, :playerId, :sessionId, :type, :step)
			ON CONFLICT ON CONSTRAINT uq_events_session_event DO NOTHING
			""", nativeQuery = true)
	int insertIfNew(Long gameId, Long playerId, UUID sessionId, String type, Integer step);

}
