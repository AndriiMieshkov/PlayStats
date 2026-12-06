package com.playstats.score;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.playstats.IntegrationTest;
import com.playstats.TestAuth;

/** Uses "stack-tower": max score 1000, min duration 3000 ms, max 5 points per second. */
@IntegrationTest
class ScoreIntegrationTest {

	private static final String GAME = "stack-tower";

	@Autowired
	private MockMvc mockMvc;

	private String auth;

	@BeforeEach
	void setUp() throws Exception {
		auth = TestAuth.registerNewPlayer(mockMvc);
	}

	@Test
	void validScoreIsSavedAndTracksPersonalBest() throws Exception {
		submit(GAME, 50, 30_000)
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.id").exists())
			.andExpect(jsonPath("$.game").value(GAME))
			.andExpect(jsonPath("$.score").value(50))
			.andExpect(jsonPath("$.personalBest").value(true));

		submit(GAME, 40, 30_000).andExpect(jsonPath("$.personalBest").value(false));
		submit(GAME, 60, 30_000).andExpect(jsonPath("$.personalBest").value(true));
	}

	@Test
	void requiresAuthentication() throws Exception {
		mockMvc.perform(post("/api/games/{slug}/scores", GAME)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"score\": 50, \"durationMs\": 30000}"))
			.andExpect(status().isUnauthorized());
	}

	@Test
	void unknownGameIsNotFound() throws Exception {
		submit("no-such-game", 50, 30_000).andExpect(status().isNotFound());
	}

	@Test
	void invalidBodyIsBadRequest() throws Exception {
		submit(GAME, -1, 0)
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.score").exists())
			.andExpect(jsonPath("$.errors.durationMs").exists());
	}

	@Test
	void implausibleScoresAreRejected() throws Exception {
		submit(GAME, 1001, 600_000)
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Score exceeds the maximum of 1000"));
		submit(GAME, 5, 1_000)
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Game session is shorter than the minimum of 3000 ms"));
		// 500 points in 10 s = 50/s, limit is 5/s
		submit(GAME, 500, 10_000)
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Score was earned faster than the game allows"));
		// Exactly at the limit is allowed: 50 points in 10 s = 5/s
		submit(GAME, 50, 10_000).andExpect(status().isCreated());
	}

	@Test
	void submissionsAreRateLimitedPerPlayer() throws Exception {
		for (int i = 0; i < 10; i++) {
			submit(GAME, 10, 30_000).andExpect(status().isCreated());
		}
		submit(GAME, 10, 30_000)
			.andExpect(status().isTooManyRequests())
			.andExpect(header().string(HttpHeaders.RETRY_AFTER, "60"));

		// The limit is per player: someone else can still submit
		auth = TestAuth.registerNewPlayer(mockMvc);
		submit(GAME, 10, 30_000).andExpect(status().isCreated());
	}

	@Test
	void myScoresShowsBestPerGameAndRecentHistory() throws Exception {
		submit(GAME, 50, 30_000);
		submit(GAME, 60, 30_000);
		submit("memory-flip", 4000, 60_000);

		mockMvc.perform(get("/api/players/me/scores").header(HttpHeaders.AUTHORIZATION, auth))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.bests.length()").value(2))
			.andExpect(jsonPath("$.bests[0].game").value("memory-flip"))
			.andExpect(jsonPath("$.bests[0].bestScore").value(4000))
			.andExpect(jsonPath("$.bests[0].plays").value(1))
			.andExpect(jsonPath("$.bests[1].game").value(GAME))
			.andExpect(jsonPath("$.bests[1].bestScore").value(60))
			.andExpect(jsonPath("$.bests[1].plays").value(2))
			.andExpect(jsonPath("$.recent.length()").value(3))
			.andExpect(jsonPath("$.recent[0].game").value("memory-flip"))
			.andExpect(jsonPath("$.recent[2].score").value(50));

		mockMvc.perform(get("/api/players/me/scores")).andExpect(status().isUnauthorized());
	}

	private ResultActions submit(String game, int score, int durationMs) throws Exception {
		return mockMvc.perform(post("/api/games/{slug}/scores", game)
			.header(HttpHeaders.AUTHORIZATION, auth)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"score\": %d, \"durationMs\": %d}".formatted(score, durationMs)));
	}

}
