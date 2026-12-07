package com.playstats.analytics;

import java.time.Instant;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Runs the event rollup/cleanup shortly after startup and then every {@code playstats.analytics.cleanup-interval}.
 * Interval-based rather than a nightly cron: free hosting sleeps when idle, so a fixed time is often missed, while
 * "on wake-up, then periodically" always catches up.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(prefix = "playstats.analytics", name = "cleanup-enabled", havingValue = "true",
		matchIfMissing = true)
public class EventRetentionScheduling {

	private final EventRetentionService retentionService;

	public EventRetentionScheduling(EventRetentionService retentionService) {
		this.retentionService = retentionService;
	}

	@Scheduled(initialDelayString = "PT1M", fixedDelayString = "${playstats.analytics.cleanup-interval:PT6H}")
	void rollUpExpiredSessions() {
		retentionService.rollUpExpiredSessions(Instant.now());
	}

}
