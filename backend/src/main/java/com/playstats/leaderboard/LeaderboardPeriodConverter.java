package com.playstats.leaderboard;

import java.util.Locale;

import org.springframework.core.convert.converter.Converter;
import org.springframework.stereotype.Component;

/** Lets clients pass {@code ?period=week} (any casing) instead of the enum constant name. */
@Component
public class LeaderboardPeriodConverter implements Converter<String, LeaderboardPeriod> {

	@Override
	public LeaderboardPeriod convert(String source) {
		return LeaderboardPeriod.valueOf(source.trim().toUpperCase(Locale.ROOT));
	}

}
