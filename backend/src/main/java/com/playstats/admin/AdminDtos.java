package com.playstats.admin;

import java.time.Instant;
import java.util.Map;

public final class AdminDtos {

	private AdminDtos() {
	}

	/**
	 * Database totals plus metrics counted since the server last started (free hosting restarts it often;
	 * /actuator/prometheus is the long-term source).
	 */
	public record Overview(long players, long scores, long rawEvents, long rolledUpDays, int liveConnections,
			Instant serverStartedAt, Map<String, Long> scoresAccepted, Map<String, Long> scoresRejected,
			Map<String, Long> rateLimited) {
	}

	/**
	 * A saved score as moderators see it.
	 * @param pace points per second as a share of the game's limit (1.0 = as fast as the server allows);
	 *             values near 1 are worth a look
	 */
	public record AdminScore(long id, String game, long playerId, String username, int score, int durationMs,
			Instant createdAt, double pace) {
	}

	public record RemovedScores(int removed) {
	}

}
