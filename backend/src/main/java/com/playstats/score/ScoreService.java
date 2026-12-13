package com.playstats.score;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.playstats.analytics.EventRepository;
import com.playstats.common.ConflictException;
import com.playstats.common.NotFoundException;
import com.playstats.common.PlayStatsMetrics;
import com.playstats.common.RateLimitExceededException;
import com.playstats.game.Game;
import com.playstats.game.GameRepository;
import com.playstats.live.LiveEvent;
import com.playstats.player.Player;
import com.playstats.player.PlayerRepository;
import com.playstats.score.ScoreDtos.MyScoresResponse;
import com.playstats.score.ScoreDtos.ScoreResponse;
import com.playstats.score.ScoreDtos.ScoreSummary;
import com.playstats.score.ScoreDtos.SubmitScoreRequest;

@Service
public class ScoreService {

	private static final Duration RATE_LIMIT_WINDOW = Duration.ofMinutes(1);
	private static final int RECENT_SCORES_LIMIT = 20;
	/** A score must be submitted within a day of starting the session. */
	private static final Duration MAX_SESSION_AGE = Duration.ofHours(24);

	private final ScoreRepository scoreRepository;
	private final GameRepository gameRepository;
	private final PlayerRepository playerRepository;
	private final EventRepository eventRepository;
	private final ScoreProperties scoreProperties;
	private final PlayStatsMetrics metrics;
	private final ApplicationEventPublisher events;
	/** Games whose scores the server computes itself, by slug. */
	private final Map<String, ScoreVerifier> verifiers;

	public ScoreService(ScoreRepository scoreRepository, GameRepository gameRepository,
			PlayerRepository playerRepository, EventRepository eventRepository, ScoreProperties scoreProperties,
			PlayStatsMetrics metrics, ApplicationEventPublisher events, List<ScoreVerifier> verifiers) {
		this.scoreRepository = scoreRepository;
		this.gameRepository = gameRepository;
		this.playerRepository = playerRepository;
		this.eventRepository = eventRepository;
		this.scoreProperties = scoreProperties;
		this.metrics = metrics;
		this.events = events;
		this.verifiers = verifiers.stream().collect(Collectors.toMap(ScoreVerifier::game, Function.identity()));
	}

	@Transactional
	public ScoreResponse submit(Long playerId, String gameSlug, SubmitScoreRequest request) {
		Game game = gameRepository.findBySlug(gameSlug)
			.orElseThrow(() -> new NotFoundException("Game not found: " + gameSlug));

		long recent = scoreRepository.countByPlayerIdAndCreatedAtAfter(playerId,
				Instant.now().minus(RATE_LIMIT_WINDOW));
		if (recent >= scoreProperties.maxSubmissionsPerMinute()) {
			throw new RateLimitExceededException("scores", "Too many score submissions, try again in a minute",
					RATE_LIMIT_WINDOW);
		}

		int durationMs;
		try {
			durationMs = measureSession(request.sessionId(), game, playerId);
			checkPlausible(game, request.score(), durationMs);
			checkVerified(game, request);
		}
		catch (ImplausibleScoreException ex) {
			metrics.scoreRejected(game.getSlug(), ex.getReason());
			throw ex;
		}
		catch (ConflictException ex) {
			metrics.scoreRejected(game.getSlug(), "duplicate");
			throw ex;
		}

		Integer previousBest = scoreRepository.findBestScore(playerId, game.getId()).orElse(null);
		Player player = playerRepository.getReferenceById(playerId);
		Score score;
		try {
			score = scoreRepository.saveAndFlush(new Score(player, game, request.sessionId(), request.score(),
					durationMs));
		}
		catch (DataIntegrityViolationException ex) {
			// The same session was submitted twice at the same moment
			metrics.scoreRejected(game.getSlug(), "duplicate");
			throw sessionAlreadyScored();
		}
		metrics.scoreAccepted(game.getSlug());
		events.publishEvent(LiveEvent.score(game.getSlug(), player.getUsername(), score.getScore()));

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

	/** Server-measured session length: from the session's start event until now. */
	private int measureSession(UUID sessionId, Game game, Long playerId) {
		Instant startedAt = eventRepository.findSessionStart(sessionId, game.getId(), playerId)
			.orElseThrow(() -> new ImplausibleScoreException("no_session", "No started play session found for this score"));
		if (scoreRepository.existsBySessionId(sessionId)) {
			throw sessionAlreadyScored();
		}
		Duration duration = Duration.between(startedAt, Instant.now());
		if (duration.compareTo(MAX_SESSION_AGE) > 0) {
			throw new ImplausibleScoreException("expired", "Play session has expired");
		}
		return (int) Math.max(1, duration.toMillis());
	}

	private static ConflictException sessionAlreadyScored() {
		return new ConflictException("A score was already submitted for this play session");
	}

	/** For games the server scores itself, the submitted score must be exactly the server's figure. */
	private void checkVerified(Game game, SubmitScoreRequest request) {
		ScoreVerifier verifier = verifiers.get(game.getSlug());
		if (verifier != null && verifier.verifiedScore(request.sessionId()) != request.score()) {
			throw new ImplausibleScoreException("mismatch", "Score doesn't match what the server recorded for this session");
		}
	}

	private static void checkPlausible(Game game, int score, int durationMs) {
		if (score > game.getMaxScore()) {
			throw new ImplausibleScoreException("over_max", "Score exceeds the maximum of " + game.getMaxScore());
		}
		if (durationMs < game.getMinDurationMs()) {
			throw new ImplausibleScoreException("too_short", "Game session is shorter than the minimum of "
					+ game.getMinDurationMs() + " ms");
		}
		// Reject scores earned faster than the game's maxScorePerSecond allows
		BigDecimal maxForDuration = game.getMaxScorePerSecond()
			.multiply(BigDecimal.valueOf(durationMs))
			.divide(BigDecimal.valueOf(1000));
		if (BigDecimal.valueOf(score).compareTo(maxForDuration) > 0) {
			throw new ImplausibleScoreException("too_fast", "Score was earned faster than the game allows");
		}
	}

}
