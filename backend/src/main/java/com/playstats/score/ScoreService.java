package com.playstats.score;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.playstats.common.NotFoundException;
import com.playstats.common.RateLimitExceededException;
import com.playstats.game.Game;
import com.playstats.game.GameRepository;
import com.playstats.player.PlayerRepository;
import com.playstats.score.ScoreDtos.MyScoresResponse;
import com.playstats.score.ScoreDtos.ScoreResponse;
import com.playstats.score.ScoreDtos.ScoreSummary;
import com.playstats.score.ScoreDtos.SubmitScoreRequest;

@Service
public class ScoreService {

	private static final Duration RATE_LIMIT_WINDOW = Duration.ofMinutes(1);
	private static final int RECENT_SCORES_LIMIT = 20;

	private final ScoreRepository scoreRepository;
	private final GameRepository gameRepository;
	private final PlayerRepository playerRepository;
	private final ScoreProperties scoreProperties;

	public ScoreService(ScoreRepository scoreRepository, GameRepository gameRepository,
			PlayerRepository playerRepository, ScoreProperties scoreProperties) {
		this.scoreRepository = scoreRepository;
		this.gameRepository = gameRepository;
		this.playerRepository = playerRepository;
		this.scoreProperties = scoreProperties;
	}

	@Transactional
	public ScoreResponse submit(Long playerId, String gameSlug, SubmitScoreRequest request) {
		Game game = gameRepository.findBySlug(gameSlug)
			.orElseThrow(() -> new NotFoundException("Game not found: " + gameSlug));

		long recent = scoreRepository.countByPlayerIdAndCreatedAtAfter(playerId,
				Instant.now().minus(RATE_LIMIT_WINDOW));
		if (recent >= scoreProperties.maxSubmissionsPerMinute()) {
			throw new RateLimitExceededException("Too many score submissions, try again in a minute",
					RATE_LIMIT_WINDOW);
		}

		checkPlausible(game, request.score(), request.durationMs());

		Integer previousBest = scoreRepository.findBestScore(playerId, game.getId()).orElse(null);
		Score score = scoreRepository.save(
				new Score(playerRepository.getReferenceById(playerId), game, request.score(), request.durationMs()));

		boolean personalBest = previousBest == null || score.getScore() > previousBest;
		return new ScoreResponse(score.getId(), game.getSlug(), score.getScore(), score.getDurationMs(),
				score.getCreatedAt(), personalBest);
	}

	@Transactional(readOnly = true)
	public MyScoresResponse myScores(Long playerId) {
		List<ScoreSummary> recent = scoreRepository.findRecentByPlayer(playerId, Limit.of(RECENT_SCORES_LIMIT))
			.stream()
			.map(ScoreSummary::from)
			.toList();
		return new MyScoresResponse(scoreRepository.findBestPerGame(playerId), recent);
	}

	private static void checkPlausible(Game game, int score, int durationMs) {
		if (score > game.getMaxScore()) {
			throw new ImplausibleScoreException("Score exceeds the maximum of " + game.getMaxScore());
		}
		if (durationMs < game.getMinDurationMs()) {
			throw new ImplausibleScoreException("Game session is shorter than the minimum of "
					+ game.getMinDurationMs() + " ms");
		}
		// Reject scores earned faster than the game's maxScorePerSecond allows
		BigDecimal maxForDuration = game.getMaxScorePerSecond()
			.multiply(BigDecimal.valueOf(durationMs))
			.divide(BigDecimal.valueOf(1000));
		if (BigDecimal.valueOf(score).compareTo(maxForDuration) > 0) {
			throw new ImplausibleScoreException("Score was earned faster than the game allows");
		}
	}

}
