package com.playstats.puzzle;

/** Thrown when a submitted puzzle solution is not accepted (HTTP 422). */
public class RejectedSolutionException extends RuntimeException {

	private final String reason;

	/** @param reason short machine-readable cause, used as a metrics tag */
	public RejectedSolutionException(String reason, String message) {
		super(message);
		this.reason = reason;
	}

	public String getReason() {
		return reason;
	}

}
