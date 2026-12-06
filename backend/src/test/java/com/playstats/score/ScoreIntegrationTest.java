package com.playstats.score;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.UUID;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.playstats.IntegrationTest;
import com.playstats.TestAuth;
import com.playstats.TestAuth.TestPlayer;
import com.playstats.TestSessions;

/** Uses "stack-tower": max score 1000, min duration 3000 ms, max 5 points per second. */
@IntegrationTest
class ScoreIntegrationTest {

	private static final String GAME = "stack-tower";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private TestPlayer player;

	@BeforeEach
	void setUp() throws Exception {
		player = TestAuth.registerPlayer(mockMvc);
	}

	@Test
	void validScoreIsSavedAndTracksPersonalBest() throws Exception {
		play(GAME, 50, Duration.ofSeconds(30))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.id").exists())
			.andExpect(jsonPath("$.game").value(GAME))
			.andExpect(jsonPath("$.score").value(50))
			.andExpect(jsonPath("$.personalBest").value(true));

		play(GAME, 40, Duration.ofSeconds(30)).andExpect(jsonPath("$.personalBest").value(false));
		play(GAME, 60, Duration.ofSeconds(30)).andExpect(jsonPath("$.personalBest").value(true));
	}

	@Test
	void durationIsMeasuredByTheServer() throws Exception {
		play(GAME, 50, Duration.ofSeconds(30))
			.andExpect(jsonPath("$.durationMs", Matchers.allOf(
					Matchers.greaterThanOrEqualTo(30_000), Matchers.lessThan(40_000))));
	}

	@Test
	void requiresAuthentication() throws Exception {
		mockMvc.perform(post("/api/games/{slug}/scores", GAME)
			.contentType(MediaType.APPLICATION_JSON)
			.content(body(50, UUID.randomUUID())))
			.andExpect(status().isUnauthorized());
	}

	@Test
	void unknownGameIsNotFound() throws Exception {
		submit("no-such-game", 50, UUID.randomUUID()).andExpect(status().isNotFound());
	}

	@Test
	void invalidBodyIsBadRequest() throws Exception {
		mockMvc.perform(post("/api/games/{slug}/scores", GAME)
			.header(HttpHeaders.AUTHORIZATION, player.authHeader())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"score\": -1}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.score").exists())
			.andExpect(jsonPath("$.errors.sessionId").exists());
	}

	@Test
	void scoreNeedsASessionTheServerSawStart() throws Exception {
		submit(GAME, 50, UUID.randomUUID())
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("No started play session found for this score"));

		// A session started by another player can't be claimed
		TestPlayer other = TestAuth.registerPlayer(mockMvc);
		UUID othersSession = TestSessions.startedAgo(jdbcTemplate, GAME, other.id(), Duration.ofSeconds(30));
		submit(GAME, 50, othersSession).andExpect(status().isUnprocessableContent());

		// A session of a different game doesn't count either
		UUID otherGame = TestSessions.startedAgo(jdbcTemplate, "memory-flip", player.id(), Duration.ofSeconds(30));
		submit(GAME, 50, otherGame).andExpect(status().isUnprocessableContent());
	}

	@Test
	void anonymousSessionCanBeScoredAfterLoggingIn() throws Exception {
		UUID session = TestSessions.startedAgo(jdbcTemplate, GAME, null, Duration.ofSeconds(30));
		submit(GAME, 50, session).andExpect(status().isCreated());
	}

	@Test
	void eachSessionCanBeScoredOnce() throws Exception {
		UUID session = TestSessions.startedAgo(jdbcTemplate, GAME, player.id(), Duration.ofSeconds(30));
		submit(GAME, 50, session).andExpect(status().isCreated());
		submit(GAME, 60, session)
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value("A score was already submitted for this play session"));
	}

	@Test
	void expiredSessionsAreRejected() throws Exception {
		play(GAME, 50, Duration.ofHours(25))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Play session has expired"));
	}

	@Test
	void implausibleScoresAreRejected() throws Exception {
		play(GAME, 1001, Duration.ofMinutes(10))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Score exceeds the maximum of 1000"));
		play(GAME, 5, Duration.ofSeconds(1))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Game session is shorter than the minimum of 3000 ms"));
		// 500 points in ~10 s = 50/s, limit is 5/s
		play(GAME, 500, Duration.ofSeconds(10))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Score was earned faster than the game allows"));
		// Within the limit: 45 points in ~10 s
		play(GAME, 45, Duration.ofSeconds(10)).andExpect(status().isCreated());
	}

	@Test
	void submissionsAreRateLimitedPerPlayer() throws Exception {
		for (int i = 0; i < 10; i++) {
			play(GAME, 10, Duration.ofSeconds(30)).andExpect(status().isCreated());
		}
		play(GAME, 10, Duration.ofSeconds(30))
			.andExpect(status().isTooManyRequests())
			.andExpect(header().string(HttpHeaders.RETRY_AFTER, "60"));

		// The limit is per player: someone else can still submit
		player = TestAuth.registerPlayer(mockMvc);
		play(GAME, 10, Duration.ofSeconds(30)).andExpect(status().isCreated());
	}

	@Test
	void myScoresShowsBestPerGameAndRecentHistory() throws Exception {
		play(GAME, 50, Duration.ofSeconds(30));
		play(GAME, 60, Duration.ofSeconds(30));
		play("memory-flip", 4000, Duration.ofSeconds(60));

		mockMvc.perform(get("/api/players/me/scores").header(HttpHeaders.AUTHORIZATION, player.authHeader()))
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

	/** Starts a session {@code played} ago for the current player, then submits its score. */
	private ResultActions play(String game, int score, Duration played) throws Exception {
		return submit(game, score, TestSessions.startedAgo(jdbcTemplate, game, player.id(), played));
	}

	private ResultActions submit(String game, int score, UUID sessionId) throws Exception {
		return mockMvc.perform(post("/api/games/{slug}/scores", game)
			.header(HttpHeaders.AUTHORIZATION, player.authHeader())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body(score, sessionId)));
	}

	private static String body(int score, UUID sessionId) {
		return "{\"score\": %d, \"sessionId\": \"%s\"}".formatted(score, sessionId);
	}

}
