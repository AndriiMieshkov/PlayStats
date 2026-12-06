package com.playstats.leaderboard;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;

public enum LeaderboardPeriod {

	/** Every score ever submitted. */
	ALL,

	/** Current calendar week, starting Monday 00:00 UTC. */
	WEEK;

	/** Start of the period containing {@code now}, or {@code null} for no lower bound. */
	public Instant startOf(Instant now) {
		return switch (this) {
			case ALL -> null;
			case WEEK -> ZonedDateTime.ofInstant(now, ZoneOffset.UTC)
				.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
				.truncatedTo(ChronoUnit.DAYS)
				.toInstant();
		};
	}

}
