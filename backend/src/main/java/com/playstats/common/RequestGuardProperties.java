package com.playstats.common;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param requestsPerMinute per-client-IP cap across the whole API
 * @param maxBodyBytes largest accepted request body (API payloads are tiny JSON objects)
 */
@ConfigurationProperties(prefix = "playstats.request-guard")
public record RequestGuardProperties(int requestsPerMinute, long maxBodyBytes) {

	public RequestGuardProperties {
		if (requestsPerMinute <= 0) {
			requestsPerMinute = 300;
		}
		if (maxBodyBytes <= 0) {
			maxBodyBytes = 16 * 1024;
		}
	}

}
