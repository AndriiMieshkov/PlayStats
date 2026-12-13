package com.playstats.common;

import java.util.Map;
import java.util.TreeMap;

import org.springframework.stereotype.Component;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;

/**
 * Business metrics (Micrometer). Exported for monitoring at /actuator/prometheus (admin only) and summarised in
 * the admin overview. Counters live in memory, so they count since the last restart.
 */
@Component
public class PlayStatsMetrics {

	public static final String SCORES_ACCEPTED = "playstats.scores.accepted";
	public static final String SCORES_REJECTED = "playstats.scores.rejected";
	public static final String RATE_LIMITED = "playstats.rate.limited";
	public static final String PUZZLES = "playstats.puzzles";

	private final MeterRegistry registry;

	public PlayStatsMetrics(MeterRegistry registry) {
		this.registry = registry;
	}

	public void scoreAccepted(String game) {
		registry.counter(SCORES_ACCEPTED, "game", game).increment();
	}

	/** @param reason why the server refused the score, e.g. implausible, no_session, duplicate */
	public void scoreRejected(String game, String reason) {
		registry.counter(SCORES_REJECTED, "game", game, "reason", reason).increment();
	}

	/** @param limiter which limit was hit: requests, login, registration, scores, events, live */
	public void rateLimited(String limiter) {
		registry.counter(RATE_LIMITED, "limiter", limiter).increment();
	}

	/** @param outcome Queen Bees boards: issued, solved, wrong, too_fast */
	public void puzzle(String outcome) {
		registry.counter(PUZZLES, "outcome", outcome).increment();
	}

	/** Sum of a counter per value of one tag, e.g. rejected scores per reason. */
	public Map<String, Long> totalsByTag(String counterName, String tag) {
		Map<String, Long> totals = new TreeMap<>();
		for (Counter counter : registry.find(counterName).counters()) {
			totals.merge(counter.getId().getTag(tag), (long) counter.count(), Long::sum);
		}
		return totals;
	}

}
