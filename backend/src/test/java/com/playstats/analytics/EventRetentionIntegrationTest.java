package com.playstats.analytics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;
import com.playstats.IntegrationTest;

/**
 * The retention job must not change any stat: rolling old sessions into daily tables and deleting their raw
 * events has to give the same numbers as before. Uses "dodge-runner" and cleans its data around each test.
 * Test profile: retention 90 days.
 */
@IntegrationTest
class EventRetentionIntegrationTest {

	private static final String GAME = "dodge-runner";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private EventRetentionService retentionService;

	private Long gameId;
	private Long playerId;

	@BeforeEach
	void setUp() {
		gameId = jdbcTemplate.queryForObject("SELECT id FROM games WHERE slug = ?", Long.class, GAME);
		cleanGame();
		playerId = jdbcTemplate.queryForObject("""
				INSERT INTO players (username, email, password_hash) VALUES (?, ?, 'x') RETURNING id
				""", Long.class, "ret_" + UUID.randomUUID().toString().substring(0, 8), UUID.randomUUID() + "@example.com");
	}

	@AfterEach
	void cleanGame() {
		jdbcTemplate.update("DELETE FROM events WHERE game_id = ?", gameId);
		jdbcTemplate.update("DELETE FROM daily_game_stats WHERE game_id = ?", gameId);
		jdbcTemplate.update("DELETE FROM daily_funnel_stats WHERE game_id = ?", gameId);
	}

	@Test
	void statsAreIdenticalBeforeAndAfterRollup() throws Exception {
		Instant old = LocalDate.now(ZoneOffset.UTC).minusDays(120).atTime(12, 0).toInstant(ZoneOffset.UTC);
		Instant recent = Instant.now().minus(Duration.ofDays(2));

		// Old sessions (outside the 90-day window), covering every shape a session can have
		UUID s1 = session(playerId, old, "start", null, 0, "progress", 1, 10, "progress", 2, 20, "finish", null, 60);
		session(null, old, "start", null, 0, "progress", 1, 5, "quit", null, 9);   // abandoned
		session(null, old, "start", null, 0);                                       // start only
		session(null, old, "progress", 3, 0);                                       // orphan: no start
		Instant beforeMidnight = old.atZone(ZoneOffset.UTC).toLocalDate().atTime(23, 59, 30).toInstant(ZoneOffset.UTC);
		session(null, beforeMidnight, "start", null, 0, "finish", null, 60);        // finishes the next day
		// Recent sessions (kept raw)
		session(playerId, recent, "start", null, 0, "finish", null, 30);
		session(null, recent, "start", null, 0, "progress", 1, 10);

		String yearBefore = stats(365);
		String weekBefore = stats(7);
		assertThat((Integer) JsonPath.read(yearBefore, "$.totals.uniquePlayers")).isEqualTo(1);

		EventRetentionService.Result result = retentionService.rollUpExpiredSessions(Instant.now());
		assertThat(result.sessions()).isEqualTo(5);
		assertThat(result.events()).isEqualTo(11);
		assertThat(count("SELECT count(*) FROM events WHERE game_id = ?")).isEqualTo(4); // only the recent sessions
		assertThat(count("SELECT count(*) FROM events WHERE session_id = '" + s1 + "'")).isZero();

		String yearAfter = stats(365);
		assertSameStats(yearAfter, yearBefore);
		// Distinct players can't be summed across rolled-up days, so the API stops reporting them
		assertThat((Object) JsonPath.read(yearAfter, "$.totals.uniquePlayers")).isNull();
		// Ranges inside the raw window are untouched, unique players included
		assertThat(stats(7)).isEqualTo(weekBefore);

		// Running again finds nothing and changes nothing (no double counting)
		assertThat(retentionService.rollUpExpiredSessions(Instant.now()).sessions()).isZero();
		assertSameStats(stats(365), yearBefore);
	}

	@Test
	void rolledUpDaysAreStoredAsPlainCounts() {
		Instant old = LocalDate.now(ZoneOffset.UTC).minusDays(100).atTime(10, 0).toInstant(ZoneOffset.UTC);
		session(null, old, "start", null, 0, "progress", 1, 10, "finish", null, 40);
		session(null, old, "start", null, 0, "quit", null, 5);

		retentionService.rollUpExpiredSessions(Instant.now());

		Map<String, Object> day = jdbcTemplate.queryForMap(
				"SELECT * FROM daily_game_stats WHERE game_id = ? AND day = ?", gameId,
				old.atZone(ZoneOffset.UTC).toLocalDate());
		assertThat(day).containsEntry("start_events", 2).containsEntry("finish_events", 1)
			.containsEntry("sessions", 2).containsEntry("finished_sessions", 1)
			.containsEntry("timed_sessions", 1).containsEntry("timed_duration_ms", 40_000L);
		assertThat(count("SELECT sum(sessions) FROM daily_funnel_stats WHERE game_id = ?")).isEqualTo(2);
	}

	@Test
	void sessionsInsideTheWindowAreKept() {
		Instant edge = LocalDate.now(ZoneOffset.UTC).minusDays(89).atStartOfDay().toInstant(ZoneOffset.UTC);
		session(null, edge, "start", null, 0, "finish", null, 30);

		assertThat(retentionService.rollUpExpiredSessions(Instant.now()).sessions()).isZero();
		assertThat(count("SELECT count(*) FROM events WHERE game_id = ?")).isEqualTo(2);
	}

	// ---------- helpers ----------

	private String stats(int days) throws Exception {
		return mockMvc.perform(get("/api/games/{slug}/stats", GAME).param("days", String.valueOf(days)))
			.andExpect(status().isOk())
			.andReturn().getResponse().getContentAsString();
	}

	private static void assertSameStats(String actual, String expected) {
		for (String path : new String[] { "$.totals.sessions", "$.totals.finishedSessions", "$.totals.completionRate",
				"$.totals.avgSessionMs", "$.funnel", "$.playsPerDay" }) {
			assertThat((Object) JsonPath.read(actual, path)).as(path).isEqualTo(JsonPath.read(expected, path));
		}
	}

	/**
	 * Inserts one session: groups of (type, step, secondsAfterStart).
	 * @return the session id
	 */
	private UUID session(Long player, Instant start, Object... events) {
		UUID session = UUID.randomUUID();
		for (int i = 0; i < events.length; i += 3) {
			jdbcTemplate.update("""
					INSERT INTO events (game_id, player_id, session_id, type, step, created_at) VALUES (?, ?, ?, ?, ?, ?)
					""", gameId, player, session, events[i], events[i + 1],
					Timestamp.from(start.plusSeconds(((Number) events[i + 2]).longValue())));
		}
		return session;
	}

	private long count(String sql) {
		Number n = sql.contains("?") ? jdbcTemplate.queryForObject(sql, Number.class, gameId)
				: jdbcTemplate.queryForObject(sql, Number.class);
		return n == null ? 0 : n.longValue();
	}

}
