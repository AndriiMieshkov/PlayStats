package com.playstats.score;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public final class ScoreDtos {

	private ScoreDtos() {
	}

	/**
	 * Final score of a play session. The session must have been started with a "start" event; the server
	 * measures its duration from that event, so the client can't claim a longer game than it played.
	 */
	public record SubmitScoreRequest(
			@NotNull @PositiveOrZero
			Integer score,

			@NotNull
			UUID sessionId) {
	}

	/** @param durationMs session length as measured by the server */
	public record ScoreResponse(Long id, String game, int score, int durationMs, Instant createdAt,
			boolean personalBest) {
	}

	/** A score in the player's history. */
	public record ScoreSummary(Long id, String game, int score, int durationMs, Instant createdAt) {

		public static ScoreSummary from(Score score) {
			return new ScoreSummary(score.getId(), score.getGame().getSlug(), score.getScore(),
					score.getDurationMs(), score.getCreatedAt());
		}

	}

	// Boxed types to match the JPQL aggregate result types
	public record GameBest(String game, Integer bestScore, Long plays) {
	}

	public record MyScoresResponse(List<GameBest> bests, List<ScoreSummary> recent) {
	}

}
