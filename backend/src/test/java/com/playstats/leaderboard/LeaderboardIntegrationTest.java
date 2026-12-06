package com.playstats.leaderboard;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import com.playstats.IntegrationTest;
import com.playstats.TestAuth;
import com.playstats.TestAuth.TestPlayer;
import com.playstats.TestSessions;

/** Uses "dodge-runner", which no other test submits to, so the board starts empty. */
@IntegrationTest
class LeaderboardIntegrationTest {

	private static final String GAME = "dodge-runner";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@BeforeEach
	void clearBoard() {
		jdbcTemplate.update("DELETE FROM scores WHERE game_id = (SELECT id FROM games WHERE slug = ?)", GAME);
	}

	@Test
	void ranksEachPlayersBestScoreWithTiesGoingToWhoeverScoredFirst() throws Exception {
		TestPlayer first = TestAuth.registerPlayer(mockMvc);
		TestPlayer second = TestAuth.registerPlayer(mockMvc);
		TestPlayer third = TestAuth.registerPlayer(mockMvc);
		submit(first, 500);
		submit(first, 900);
		submit(second, 900);
		submit(third, 300);

		mockMvc.perform(get("/api/games/{slug}/leaderboard", GAME))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.game").value(GAME))
			.andExpect(jsonPath("$.period").value("all"))
			.andExpect(jsonPath("$.since").value(nullValue()))
			.andExpect(jsonPath("$.entries.length()").value(3))
			.andExpect(jsonPath("$.entries[0].rank").value(1))
			.andExpect(jsonPath("$.entries[0].username").value(first.username()))
			.andExpect(jsonPath("$.entries[0].score").value(900))
			.andExpect(jsonPath("$.entries[1].rank").value(2))
			.andExpect(jsonPath("$.entries[1].username").value(second.username()))
			.andExpect(jsonPath("$.entries[2].username").value(third.username()))
			.andExpect(jsonPath("$.entries[2].score").value(300));
	}

	@Test
	void weeklyBoardIgnoresScoresFromBeforeThisWeek() throws Exception {
		TestPlayer current = TestAuth.registerPlayer(mockMvc);
		TestPlayer veteran = TestAuth.registerPlayer(mockMvc);
		submit(current, 800);
		insertScore(veteran, 5000, Instant.now().minus(Duration.ofDays(8)));

		mockMvc.perform(get("/api/games/{slug}/leaderboard", GAME).param("period", "all"))
			.andExpect(jsonPath("$.entries.length()").value(2))
			.andExpect(jsonPath("$.entries[0].username").value(veteran.username()));

		mockMvc.perform(get("/api/games/{slug}/leaderboard", GAME).param("period", "week"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.period").value("week"))
			.andExpect(jsonPath("$.since").value(Matchers.notNullValue()))
			.andExpect(jsonPath("$.entries.length()").value(1))
			.andExpect(jsonPath("$.entries[0].username").value(current.username()));
	}

	@Test
	void limitCapsTheNumberOfEntries() throws Exception {
		for (int i = 0; i < 3; i++) {
			submit(TestAuth.registerPlayer(mockMvc), 100 * (i + 1));
		}

		mockMvc.perform(get("/api/games/{slug}/leaderboard", GAME).param("limit", "2"))
			.andExpect(jsonPath("$.entries.length()").value(2))
			.andExpect(jsonPath("$.entries[0].score").value(300));
	}

	@Test
	void rejectsBadParametersAndUnknownGames() throws Exception {
		mockMvc.perform(get("/api/games/{slug}/leaderboard", GAME).param("period", "month"))
			.andExpect(status().isBadRequest());
		mockMvc.perform(get("/api/games/{slug}/leaderboard", GAME).param("limit", "0"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.limit").exists());
		mockMvc.perform(get("/api/games/{slug}/leaderboard", GAME).param("limit", "101"))
			.andExpect(status().isBadRequest());
		mockMvc.perform(get("/api/games/{slug}/leaderboard", "no-such-game"))
			.andExpect(status().isNotFound());
	}

	private void submit(TestPlayer player, int score) throws Exception {
		UUID session = TestSessions.startedAgo(jdbcTemplate, GAME, player.id(), Duration.ofMinutes(1));
		mockMvc.perform(post("/api/games/{slug}/scores", GAME)
			.header(HttpHeaders.AUTHORIZATION, player.authHeader())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"score\": %d, \"sessionId\": \"%s\"}".formatted(score, session)))
			.andExpect(status().isCreated());
	}

	/** Inserts directly so the score can be backdated. */
	private void insertScore(TestPlayer player, int score, Instant createdAt) {
		jdbcTemplate.update("""
				INSERT INTO scores (player_id, game_id, score, duration_ms, created_at)
				SELECT p.id, g.id, ?, 60000, ? FROM players p, games g WHERE p.username = ? AND g.slug = ?
				""", score, Timestamp.from(createdAt), player.username(), GAME);
	}

}
