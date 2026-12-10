package com.playstats.common;

import java.time.Duration;

/** Thrown when a client sends too many requests (HTTP 429). */
public class RateLimitExceededException extends RuntimeException {

	private final String limiter;
	private final Duration retryAfter;

	/** @param limiter name of the limit that was hit, used as a metrics tag */
	public RateLimitExceededException(String limiter, String message, Duration retryAfter) {
		super(message);
		this.limiter = limiter;
		this.retryAfter = retryAfter;
	}

	public String getLimiter() {
		return limiter;
	}

	public Duration getRetryAfter() {
		return retryAfter;
	}

}
