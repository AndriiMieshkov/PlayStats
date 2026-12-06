package com.playstats.leaderboard;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class LeaderboardRepository {

	public record Row(String username, int score, Instant achievedAt) {
	}

	/*
	 * Each player's best score in the window (earliest wins if they hit the same score twice),
	 * then ranked by score, with ties going to whoever got there first.
	 */
	private static final String TOP_SCORES_SQL = """
			WITH best AS (
			    SELECT DISTINCT ON (s.player_id) s.player_id, s.score, s.created_at
			    FROM scores s
			    WHERE s.game_id = :gameId
			      AND (CAST(:since AS TIMESTAMPTZ) IS NULL OR s.created_at >= :since)
			    ORDER BY s.player_id, s.score DESC, s.created_at ASC
			)
			SELECT p.username, b.score, b.created_at
			FROM best b
			JOIN players p ON p.id = b.player_id
			ORDER BY b.score DESC, b.created_at ASC
			LIMIT :limit
			""";

	private final JdbcClient jdbcClient;

	public LeaderboardRepository(JdbcClient jdbcClient) {
		this.jdbcClient = jdbcClient;
	}

	public List<Row> findTopScores(long gameId, Instant since, int limit) {
		return jdbcClient.sql(TOP_SCORES_SQL)
			.param("gameId", gameId)
			.param("since", since == null ? null : Timestamp.from(since))
			.param("limit", limit)
			.query((rs, rowNum) -> new Row(rs.getString("username"), rs.getInt("score"),
					rs.getTimestamp("created_at").toInstant()))
			.list();
	}

}
