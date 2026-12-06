package com.playstats.score;

import java.time.Instant;
import java.util.List;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

public final class ScoreDtos {

	private ScoreDtos() {
	}

	/** One finished play session, as reported by the game client. */
	public record SubmitScoreRequest(
			@NotNull @PositiveOrZero
			Integer score,

			// Capped at 24h; anything longer is not a single play session
			@NotNull @Positive @Max(86_400_000)
			Integer durationMs) {
	}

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
