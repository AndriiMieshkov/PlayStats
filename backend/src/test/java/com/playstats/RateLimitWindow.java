package com.playstats;

/**
 * The in-memory limiters count per calendar minute. A test that sends N requests must not straddle a minute
 * boundary, or the count resets midway and the test flakes.
 */
public final class RateLimitWindow {

	private static final long MARGIN_MS = 10_000;

	private RateLimitWindow() {
	}

	/** Sleeps into the next minute if fewer than 10 s are left in the current one. */
	public static void awaitFreshWindow() throws InterruptedException {
		long remaining = 60_000 - System.currentTimeMillis() % 60_000;
		if (remaining < MARGIN_MS) {
			Thread.sleep(remaining + 50);
		}
	}

}
