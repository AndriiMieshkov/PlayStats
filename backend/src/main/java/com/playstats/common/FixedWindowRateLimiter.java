package com.playstats.common;

import java.time.Clock;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * In-memory per-key limiter: at most {@code limit} hits per key per calendar minute.
 * Counts reset at the start of each minute. State is per instance, which is fine for a single
 * backend container; multiple instances would each allow the full limit.
 */
public class FixedWindowRateLimiter {

	private final int limit;
	private final Clock clock;
	private final ConcurrentHashMap<String, AtomicInteger> counts = new ConcurrentHashMap<>();
	private volatile long currentMinute;

	public FixedWindowRateLimiter(int limit, Clock clock) {
		this.limit = limit;
		this.clock = clock;
		this.currentMinute = minuteNow();
	}

	/** Records a hit for {@code key} and returns whether it is within the limit. */
	public boolean tryAcquire(String key) {
		long minute = minuteNow();
		if (minute != currentMinute) {
			synchronized (this) {
				if (minute != currentMinute) {
					counts.clear();
					currentMinute = minute;
				}
			}
		}
		return counts.computeIfAbsent(key, k -> new AtomicInteger()).incrementAndGet() <= limit;
	}

	private long minuteNow() {
		return clock.millis() / 60_000;
	}

}
