package com.playstats.analytics;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.playstats.analytics.AnalyticsDtos.EventRequest;
import com.playstats.analytics.AnalyticsDtos.FunnelStage;
import com.playstats.analytics.AnalyticsDtos.StatsResponse;
import com.playstats.analytics.AnalyticsDtos.Totals;
import com.playstats.analytics.StatsRepository.SessionSums;
import com.playstats.analytics.StatsRepository.StepCount;
import com.playstats.common.FixedWindowRateLimiter;
import com.playstats.common.NotFoundException;
import com.playstats.common.RateLimitExceededException;
import com.playstats.game.Game;
import com.playstats.game.GameRepository;
import com.playstats.live.LiveEvent;

@Service
public class AnalyticsService {

	/** Funnel shows at most this many progress steps; deeper ones are folded into the last. */
	private static final int MAX_FUNNEL_STEPS = 20;

	private final EventRepository eventRepository;
	private final StatsRepository statsRepository;
	private final GameRepository gameRepository;
	private final AnalyticsProperties properties;
	private final FixedWindowRateLimiter rateLimiter;
	private final ApplicationEventPublisher events;

	public AnalyticsService(EventRepository eventRepository, StatsRepository statsRepository,
			GameRepository gameRepository, AnalyticsProperties properties, ApplicationEventPublisher events) {
		this.eventRepository = eventRepository;
		this.statsRepository = statsRepository;
		this.gameRepository = gameRepository;
		this.properties = properties;
		this.rateLimiter = new FixedWindowRateLimiter(properties.maxEventsPerMinute(), Clock.systemUTC());
		this.events = events;
	}

	/**
	 * Records an event. A session keeps at most one row per (type, step): resending an event is a no-op.
	 * @param playerId null for anonymous players
	 */
	@Transactional
	public void record(String gameSlug, EventRequest request, Long playerId, String clientIp) {
		if (!rateLimiter.tryAcquire(clientIp)) {
			throw new RateLimitExceededException("events", "Too many events, slow down", Duration.ofMinutes(1));
		}
		Game game = findGame(gameSlug);
		int inserted = eventRepository.insertIfNew(game.getId(), playerId, request.sessionId(), request.type(),
				request.step());
		// Progress steps would be noise for live viewers; resent events (inserted = 0) are not news
		if (inserted > 0 && !Event.PROGRESS.equals(request.type())) {
			events.publishEvent(LiveEvent.activity(game.getSlug(), request.type()));
		}
	}

	@Transactional(readOnly = true)
	public StatsResponse stats(String gameSlug, int days) {
		Game game = findGame(gameSlug);
		LocalDate today = LocalDate.now(ZoneOffset.UTC);
		LocalDate from = today.minusDays(days - 1L);
		Instant since = from.atStartOfDay(ZoneOffset.UTC).toInstant();

		// Recent sessions are raw events, older ones live in daily rollups; all metrics are sums of both
		SessionSums raw = statsRepository.rawTotals(game.getId(), since);
		SessionSums rolledUp = statsRepository.rolledUpTotals(game.getId(), from);
		SessionSums t = raw.plus(rolledUp);
		Long avgSessionMs = t.timedSessions() == 0 ? null : Math.round(t.timedDurationMs() / t.timedSessions());
		// Distinct players can't be added across days, so they're only reported while the range is all raw data
		Long uniquePlayers = rolledUp.sessions() == 0 ? raw.uniquePlayers() : null;
		Totals totals = new Totals(t.sessions(), t.finished(), ratio(t.finished(), t.sessions()), avgSessionMs,
				uniquePlayers);

		return new StatsResponse(game.getSlug(), days, since, properties.retentionDays(), totals,
				statsRepository.playsPerDay(game.getId(), since, from, today),
				funnel(statsRepository.sessionsByMaxStep(game.getId(), since, from), t));
	}

	/** start → step 1 → step 2 → … → finish; each stage counts sessions that got at least that far. */
	private static List<FunnelStage> funnel(List<StepCount> counts, SessionSums t) {
		int deepest = counts.stream().mapToInt(StepCount::maxStep).max().orElse(0);
		deepest = Math.min(deepest, MAX_FUNNEL_STEPS);

		List<FunnelStage> stages = new ArrayList<>();
		stages.add(new FunnelStage("start", t.sessions(), t.sessions() == 0 ? 0 : 1));
		for (int step = 1; step <= deepest; step++) {
			int s = step;
			long reached = counts.stream().filter(c -> c.maxStep() >= s).mapToLong(StepCount::sessions).sum();
			stages.add(new FunnelStage("step " + step, reached, ratio(reached, t.sessions())));
		}
		stages.add(new FunnelStage("finish", t.finished(), ratio(t.finished(), t.sessions())));
		return stages;
	}

	private static double ratio(long part, long whole) {
		return whole == 0 ? 0 : Math.round(1000.0 * part / whole) / 1000.0;
	}

	private Game findGame(String slug) {
		return gameRepository.findBySlug(slug).orElseThrow(() -> new NotFoundException("Game not found: " + slug));
	}

}
