package com.playstats.live;

import java.util.Map;

/**
 * Something viewers of a game should see right away. Published as a Spring application event inside the
 * transaction that caused it and sent to subscribers only after that transaction commits.
 *
 * @param name SSE event name: {@code score}, {@code activity} or {@code leaderboard}
 */
public record LiveEvent(String game, String name, Map<String, Object> data) {

	/** A score was saved: leaderboards refresh and the dashboard's activity feed shows it. */
	public static LiveEvent score(String game, String username, int score) {
		return new LiveEvent(game, "score", Map.of("username", username, "score", score));
	}

	/** A play session started, finished or was abandoned: the dashboard refreshes its stats. */
	public static LiveEvent activity(String game, String type) {
		return new LiveEvent(game, "activity", Map.of("type", type));
	}

	/** Scores were removed by an admin: leaderboards refresh. */
	public static LiveEvent leaderboardChanged(String game) {
		return new LiveEvent(game, "leaderboard", Map.of());
	}

}
