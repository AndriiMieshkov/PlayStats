package com.playstats.score;

import java.util.UUID;

/**
 * For games where the server can work out the score itself (e.g. it checked and timed every move): a submitted
 * score must then match the server's figure exactly, on top of the usual plausibility checks.
 */
public interface ScoreVerifier {

	/** Slug of the game this verifier scores. */
	String game();

	/**
	 * The score the server computed for this play session.
	 * @throws ImplausibleScoreException if the session hasn't earned a score
	 */
	int verifiedScore(UUID sessionId);

}
