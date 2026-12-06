package com.playstats.analytics;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.playstats.analytics.AnalyticsDtos.EventRequest;
import com.playstats.analytics.AnalyticsDtos.FunnelStage;
import com.playstats.analytics.AnalyticsDtos.StatsResponse;
import com.playstats.analytics.AnalyticsDtos.Totals;
import com.playstats.common.FixedWindowRateLimiter;
import com.playstats.common.NotFoundException;
import com.playstats.common.RateLimitExceededException;
import com.playstats.game.Game;
import com.playstats.game.GameRepository;
import com.playstats.player.Player;
import com.playstats.player.PlayerRepository;

@Service
public class AnalyticsService {

	/** Funnel shows at most this many progress steps; deeper ones are folded into the last. */
	private static final int MAX_FUNNEL_STEPS = 20;

	private final EventRepository eventRepository;
	private final StatsRepository statsRepository;
	private final GameRepository gameRepository;
	private final PlayerRepository playerRepository;
	private final FixedWindowRateLimiter rateLimiter;

	public AnalyticsService(EventRepository eventRepository, StatsRepository statsRepository,
			GameRepository gameRepository, PlayerRepository playerRepository, AnalyticsProperties properties) {
		this.eventRepository = eventRepository;
		this.statsRepository = statsRepository;
		this.gameRepository = gameRepository;
		this.playerRepository = playerRepository;
		this.rateLimiter = new FixedWindowRateLimiter(properties.maxEventsPerMinute(), Clock.systemUTC());
	}

	/** @param playerId null for anonymous players */
	@Transactional
	public void record(String gameSlug, EventRequest request, Long playerId, String clientIp) {
		if (!rateLimiter.tryAcquire(clientIp)) {
			throw new RateLimitExceededException("Too many events, slow down", Duration.ofMinutes(1));
		}
		Game game = findGame(gameSlug);
		Player player = playerId == null ? null : playerRepository.getReferenceById(playerId);
		eventRepository.save(new Event(game, player, request.sessionId(), request.type(), request.step()));
	}

	@Transactional(readOnly = true)
	public StatsResponse stats(String gameSlug, int days) {
		Game game = findGame(gameSlug);
		LocalDate today = LocalDate.now(ZoneOffset.UTC);
		LocalDate from = today.minusDays(days - 1L);
		Instant since = from.atStartOfDay(ZoneOffset.UTC).toInstant();

		StatsRepository.SessionTotals t = statsRepository.totals(game.getId(), since);
		Totals totals = new Totals(t.started(), t.finished(), ratio(t.finished(), t.started()),
				t.avgSessionMs() == null ? null : Math.round(t.avgSessionMs()), t.uniquePlayers());

		return new StatsResponse(game.getSlug(), days, since, totals,
				statsRepository.playsPerDay(game.getId(), since, from, today),
				funnel(statsRepository.sessionsByMaxStep(game.getId(), since), t));
	}

	/** start → step 1 → step 2 → … → finish; each stage counts sessions that got at least that far. */
	private static List<FunnelStage> funnel(List<StatsRepository.StepCount> counts, StatsRepository.SessionTotals t) {
		int deepest = counts.stream().mapToInt(StatsRepository.StepCount::maxStep).max().orElse(0);
		deepest = Math.min(deepest, MAX_FUNNEL_STEPS);

		List<FunnelStage> stages = new ArrayList<>();
		stages.add(new FunnelStage("start", t.started(), t.started() == 0 ? 0 : 1));
		for (int step = 1; step <= deepest; step++) {
			int s = step;
			long reached = counts.stream().filter(c -> c.maxStep() >= s).mapToLong(StatsRepository.StepCount::sessions).sum();
			stages.add(new FunnelStage("step " + step, reached, ratio(reached, t.started())));
		}
		stages.add(new FunnelStage("finish", t.finished(), ratio(t.finished(), t.started())));
		return stages;
	}

	private static double ratio(long part, long whole) {
		return whole == 0 ? 0 : Math.round(1000.0 * part / whole) / 1000.0;
	}

	private Game findGame(String slug) {
		return gameRepository.findBySlug(slug).orElseThrow(() -> new NotFoundException("Game not found: " + slug));
	}

}
