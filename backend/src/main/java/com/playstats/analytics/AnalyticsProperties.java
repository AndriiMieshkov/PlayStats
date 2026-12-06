package com.playstats.analytics;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** @param maxEventsPerMinute per-client-IP cap on analytics events */
@ConfigurationProperties(prefix = "playstats.analytics")
public record AnalyticsProperties(int maxEventsPerMinute) {

	public AnalyticsProperties {
		if (maxEventsPerMinute <= 0) {
			maxEventsPerMinute = 60;
		}
	}

}
