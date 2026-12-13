package com.playstats.puzzle;

import java.time.Instant;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.Scheduled;

/** Deletes old Queen Bees boards on the same schedule as the analytics cleanup (see EventRetentionScheduling). */
@Configuration
@ConditionalOnProperty(prefix = "playstats.analytics", name = "cleanup-enabled", havingValue = "true",
		matchIfMissing = true)
public class PuzzleCleanupScheduling {

	private final QueenBeesService service;

	public PuzzleCleanupScheduling(QueenBeesService service) {
		this.service = service;
	}

	@Scheduled(initialDelayString = "PT1M", fixedDelayString = "${playstats.analytics.cleanup-interval:PT6H}")
	void deleteOldBoards() {
		service.deleteOldBoards(Instant.now());
	}

}
