package com.playstats.analytics;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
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

}
