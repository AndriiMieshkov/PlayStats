package com.playstats.analytics;

import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.lessThan;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import com.playstats.IntegrationTest;

/**
 * Inserts events directly (to control timestamps) for "dodge-runner", which no other test sends events to.
 */
@IntegrationTest
class StatsIntegrationTest {

	private static final String GAME = "dodge-runner";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private Long playerId;

	@BeforeEach
	void setUp() {
		jdbcTemplate.update("DELETE FROM events WHERE game_id = (SELECT id FROM games WHERE slug = ?)", GAME);
		jdbcTemplate.update("DELETE FROM daily_game_stats WHERE game_id = (SELECT id FROM games WHERE slug = ?)", GAME);
		jdbcTemplate.update("DELETE FROM daily_funnel_stats WHERE game_id = (SELECT id FROM games WHERE slug = ?)", GAME);
		playerId = jdbcTemplate.queryForObject("""
				INSERT INTO players (username, email, password_hash) VALUES (?, ?, 'x') RETURNING id
				""", Long.class, "stats_" + UUID.randomUUID().toString().substring(0, 8),
				UUID.randomUUID() + "@example.com");
	}

	@Test
	void aggregatesSessionsFunnelAndDailyPlays() throws Exception {
		Instant now = Instant.now();
		Instant twoDaysAgo = now.minus(Duration.ofDays(2));

		// S1: logged-in player, reaches step 2 and finishes
		UUID s1 = UUID.randomUUID();
		insert(s1, playerId, "start", null, now);
		insert(s1, playerId, "progress", 1, now);
		insert(s1, playerId, "progress", 2, now);
		insert(s1, playerId, "finish", null, now);
		// S2: anonymous, drops off after step 1
		UUID s2 = UUID.randomUUID();
		insert(s2, null, "start", null, now);
		insert(s2, null, "progress", 1, now);
		insert(s2, null, "quit", null, now);
		// S3: anonymous, starts and leaves
		insert(UUID.randomUUID(), null, "start", null, now);
		// S4: same player again, quick finish
		UUID s4 = UUID.randomUUID();
		insert(s4, playerId, "start", null, now);
		insert(s4, playerId, "finish", null, now);
		// S5: two days ago, 60 s session
		UUID s5 = UUID.randomUUID();
		insert(s5, null, "start", null, twoDaysAgo);
		insert(s5, null, "finish", null, twoDaysAgo.plusSeconds(60));
		// Outside the 7-day window: ignored
		UUID old = UUID.randomUUID();
		insert(old, null, "start", null, now.minus(Duration.ofDays(40)));
		insert(old, null, "finish", null, now.minus(Duration.ofDays(40)));

		mockMvc.perform(get("/api/games/{slug}/stats", GAME).param("days", "7"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.game").value(GAME))
			.andExpect(jsonPath("$.days").value(7))
			.andExpect(jsonPath("$.retentionDays").value(90))
			.andExpect(jsonPath("$.totals.sessions").value(5))
			.andExpect(jsonPath("$.totals.finishedSessions").value(3))
			.andExpect(jsonPath("$.totals.completionRate").value(0.6))
			.andExpect(jsonPath("$.totals.uniquePlayers").value(1))
			// (60 000 + ~0 + ~0) / 3
			.andExpect(jsonPath("$.totals.avgSessionMs", allOf(greaterThanOrEqualTo(20_000), lessThan(21_000))))
			.andExpect(jsonPath("$.funnel.length()").value(4))
			.andExpect(jsonPath("$.funnel[0].stage").value("start"))
			.andExpect(jsonPath("$.funnel[0].sessions").value(5))
			.andExpect(jsonPath("$.funnel[1].stage").value("step 1"))
			.andExpect(jsonPath("$.funnel[1].sessions").value(2))
			.andExpect(jsonPath("$.funnel[1].rate").value(0.4))
			.andExpect(jsonPath("$.funnel[2].stage").value("step 2"))
			.andExpect(jsonPath("$.funnel[2].sessions").value(1))
			.andExpect(jsonPath("$.funnel[3].stage").value("finish"))
			.andExpect(jsonPath("$.funnel[3].sessions").value(3))
			.andExpect(jsonPath("$.playsPerDay.length()").value(7))
			.andExpect(jsonPath("$.playsPerDay[6].date").value(LocalDate.now(ZoneOffset.UTC).toString()))
			.andExpect(jsonPath("$.playsPerDay[6].starts").value(4))
			.andExpect(jsonPath("$.playsPerDay[6].finishes").value(2))
			.andExpect(jsonPath("$.playsPerDay[4].starts").value(1))
			.andExpect(jsonPath("$.playsPerDay[4].finishes").value(1))
			.andExpect(jsonPath("$.playsPerDay[0].starts").value(0));
	}

	@Test
	void emptyGameReturnsZeros() throws Exception {
		mockMvc.perform(get("/api/games/{slug}/stats", GAME))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.days").value(30))
			.andExpect(jsonPath("$.totals.sessions").value(0))
			.andExpect(jsonPath("$.totals.completionRate").value(0.0))
			.andExpect(jsonPath("$.totals.avgSessionMs").value(nullValue()))
			.andExpect(jsonPath("$.funnel.length()").value(2))
			.andExpect(jsonPath("$.playsPerDay.length()").value(30));
	}

	@Test
	void rejectsBadParametersAndUnknownGames() throws Exception {
		mockMvc.perform(get("/api/games/{slug}/stats", GAME).param("days", "0")).andExpect(status().isBadRequest());
		mockMvc.perform(get("/api/games/{slug}/stats", GAME).param("days", "366")).andExpect(status().isBadRequest());
		mockMvc.perform(get("/api/games/{slug}/stats", "no-such-game")).andExpect(status().isNotFound());
	}

	private void insert(UUID session, Long player, String type, Integer step, Instant at) {
		jdbcTemplate.update("""
				INSERT INTO events (game_id, player_id, session_id, type, step, created_at)
				SELECT id, ?, ?, ?, ?, ? FROM games WHERE slug = ?
				""", player, session, type, step, Timestamp.from(at), GAME);
	}

}
