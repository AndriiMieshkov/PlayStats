package com.playstats.analytics;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param maxEventsPerMinute per-client-IP cap on analytics events
 * @param retentionDays days of raw events to keep; older sessions are rolled up into daily stats and deleted
 * @param cleanupInterval how often the rollup/cleanup job runs (also once shortly after startup)
 * @param cleanupEnabled set false to turn the scheduled job off (e.g. in tests)
 */
@ConfigurationProperties(prefix = "playstats.analytics")
public record AnalyticsProperties(int maxEventsPerMinute, int retentionDays, Duration cleanupInterval,
		Boolean cleanupEnabled) {

	public AnalyticsProperties {
		if (maxEventsPerMinute <= 0) {
			maxEventsPerMinute = 60;
		}
		if (retentionDays <= 0) {
			retentionDays = 90;
		}
		if (cleanupInterval == null) {
			cleanupInterval = Duration.ofHours(6);
		}
		if (cleanupEnabled == null) {
			cleanupEnabled = true;
		}
	}

}
