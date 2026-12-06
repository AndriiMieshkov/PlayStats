package com.playstats.score;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** @param maxSubmissionsPerMinute per-player cap on score submissions across all games */
@ConfigurationProperties(prefix = "playstats.scores")
public record ScoreProperties(int maxSubmissionsPerMinute) {

	public ScoreProperties {
		if (maxSubmissionsPerMinute <= 0) {
			maxSubmissionsPerMinute = 10;
		}
	}

}
