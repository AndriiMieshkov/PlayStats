package com.playstats.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.Test;

class FixedWindowRateLimiterTest {

	/** Clock whose time the test can move forward. */
	private static final class TestClock extends Clock {

		private final AtomicLong millis = new AtomicLong(Instant.parse("2026-01-01T00:00:00Z").toEpochMilli());

		void advanceSeconds(long seconds) {
			millis.addAndGet(seconds * 1000);
		}

		@Override
		public long millis() {
			return millis.get();
		}

		@Override
		public Instant instant() {
			return Instant.ofEpochMilli(millis());
		}

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

	}

	private final TestClock clock = new TestClock();
	private final FixedWindowRateLimiter limiter = new FixedWindowRateLimiter(3, clock);

	@Test
	void allowsUpToLimitPerKeyThenBlocks() {
		assertThat(limiter.tryAcquire("a")).isTrue();
		assertThat(limiter.tryAcquire("a")).isTrue();
		assertThat(limiter.tryAcquire("a")).isTrue();
		assertThat(limiter.tryAcquire("a")).isFalse();
		assertThat(limiter.tryAcquire("b")).isTrue();
	}

	@Test
	void resetsAtNextMinute() {
		for (int i = 0; i < 3; i++) {
			limiter.tryAcquire("a");
		}
		clock.advanceSeconds(59);
		assertThat(limiter.tryAcquire("a")).isFalse();
		clock.advanceSeconds(1);
		assertThat(limiter.tryAcquire("a")).isTrue();
	}

}
