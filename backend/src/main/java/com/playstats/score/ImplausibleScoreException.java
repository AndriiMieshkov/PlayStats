package com.playstats.score;

/** Thrown when a submitted score fails the game's plausibility checks (HTTP 422). */
public class ImplausibleScoreException extends RuntimeException {

	public ImplausibleScoreException(String message) {
		super(message);
	}

}
