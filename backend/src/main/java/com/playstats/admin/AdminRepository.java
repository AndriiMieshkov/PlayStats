package com.playstats.admin;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.playstats.admin.AdminDtos.AdminScore;

@Repository
public class AdminRepository {

	/** Owner of a removed score, so the right leaderboard is refreshed and the audit log is complete. */
	public record RemovedScore(String game, long playerId, int score) {
	}

	public record Counts(long players, long scores, long rawEvents, long rolledUpDays) {
	}

	private static final RowMapper<RemovedScore> REMOVED_SCORE = (rs, rowNum) -> new RemovedScore(
			rs.getString("slug"), rs.getLong("player_id"), rs.getInt("score"));

	private final JdbcClient jdbcClient;

	public AdminRepository(JdbcClient jdbcClient) {
		this.jdbcClient = jdbcClient;
	}

	public Counts counts() {
		return jdbcClient.sql("""
				SELECT (SELECT count(*) FROM players) AS players,
				       (SELECT count(*) FROM scores) AS scores,
				       (SELECT count(*) FROM events) AS raw_events,
				       (SELECT count(DISTINCT day) FROM daily_game_stats) AS rolled_up_days
				""")
			.query((rs, rowNum) -> new Counts(rs.getLong("players"), rs.getLong("scores"), rs.getLong("raw_events"),
					rs.getLong("rolled_up_days")))
			.single();
	}

	/** Newest first, optionally for one game. */
	public List<AdminScore> recentScores(String game, int limit) {
		return jdbcClient.sql("""
				SELECT s.id, g.slug, p.id AS player_id, p.username, s.score, s.duration_ms, s.created_at,
				       CAST(s.score * 1000.0 / s.duration_ms / g.max_score_per_second AS DOUBLE PRECISION) AS pace
				FROM scores s
				JOIN games g ON g.id = s.game_id
				JOIN players p ON p.id = s.player_id
				WHERE CAST(:game AS TEXT) IS NULL OR g.slug = :game
				ORDER BY s.created_at DESC, s.id DESC
				LIMIT :limit
				""")
			.param("game", game)
			.param("limit", limit)
			.query((rs, rowNum) -> new AdminScore(rs.getLong("id"), rs.getString("slug"), rs.getLong("player_id"),
					rs.getString("username"), rs.getInt("score"), rs.getInt("duration_ms"),
					rs.getTimestamp("created_at").toInstant(), Math.round(rs.getDouble("pace") * 100) / 100.0))
			.list();
	}

	public Optional<RemovedScore> deleteScore(long scoreId) {
		return jdbcClient.sql("""
				DELETE FROM scores s USING games g
				WHERE s.id = :id AND g.id = s.game_id
				RETURNING g.slug, s.player_id, s.score
				""")
			.param("id", scoreId)
			.query(REMOVED_SCORE)
			.optional();
	}

	public List<RemovedScore> deletePlayerScores(long playerId) {
		return jdbcClient.sql("""
				DELETE FROM scores s USING games g
				WHERE s.player_id = :playerId AND g.id = s.game_id
				RETURNING g.slug, s.player_id, s.score
				""")
			.param("playerId", playerId)
			.query(REMOVED_SCORE)
			.list();
	}

	public boolean playerExists(long playerId) {
		return jdbcClient.sql("SELECT EXISTS (SELECT 1 FROM players WHERE id = :id)")
			.param("id", playerId)
			.query(Boolean.class)
			.single();
	}

	/** @return how many of the usernames exist (and are now admins) */
	public int promoteToAdmin(List<String> usernames) {
		if (usernames.isEmpty()) {
			return 0;
		}
		return jdbcClient.sql("UPDATE players SET role = 'ADMIN' WHERE lower(username) IN (:names)")
			.param("names", usernames.stream().map(name -> name.toLowerCase(Locale.ROOT)).toList())
			.update();
	}

}
