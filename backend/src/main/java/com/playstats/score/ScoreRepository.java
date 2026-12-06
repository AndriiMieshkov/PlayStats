package com.playstats.score;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.playstats.score.ScoreDtos.GameBest;

public interface ScoreRepository extends JpaRepository<Score, Long> {

	long countByPlayerIdAndCreatedAtAfter(Long playerId, Instant since);

	boolean existsBySessionId(UUID sessionId);

	@Query("SELECT max(s.score) FROM Score s WHERE s.player.id = :playerId AND s.game.id = :gameId")
	Optional<Integer> findBestScore(Long playerId, Long gameId);

	@Query("SELECT s FROM Score s JOIN FETCH s.game WHERE s.player.id = :playerId ORDER BY s.createdAt DESC")
	List<Score> findRecentByPlayer(Long playerId, Limit limit);

	@Query("""
			SELECT new com.playstats.score.ScoreDtos$GameBest(g.slug, max(s.score), count(s))
			FROM Score s JOIN s.game g
			WHERE s.player.id = :playerId
			GROUP BY g.slug
			ORDER BY g.slug
			""")
	List<GameBest> findBestPerGame(Long playerId);

}
