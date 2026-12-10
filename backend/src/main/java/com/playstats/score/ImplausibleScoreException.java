package com.playstats.score;

/** Thrown when a submitted score fails the game's plausibility checks (HTTP 422). */
public class ImplausibleScoreException extends RuntimeException {

	private final String reason;

	/** @param reason short machine-readable cause, used as a metrics tag */
	public ImplausibleScoreException(String reason, String message) {
		super(message);
		this.reason = reason;
	}

	public String getReason() {
		return reason;
	}

}
