package com.playstats.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.playstats.IntegrationTest;
import com.playstats.TestAuth;
import com.playstats.TestAuth.TestPlayer;
import com.playstats.TestSessions;
import com.playstats.auth.TokenService;
import com.playstats.player.PlayerRepository;

/** Scores go to "hive-mind" (max 1000, min 12 s, 100 points/s); each test only touches its own players' scores. */
@IntegrationTest
class AdminIntegrationTest {

	private static final String GAME = "hive-mind";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private PlayerRepository playerRepository;

	@Autowired
	private TokenService tokenService;

	@Autowired
	private AdminRepository adminRepository;

	private TestPlayer admin;
	private TestPlayer player;

	@BeforeEach
	void setUp() throws Exception {
		admin = TestAuth.registerAdmin(mockMvc, jdbcTemplate, playerRepository, tokenService);
		player = TestAuth.registerPlayer(mockMvc);
	}

	@Test
	void adminEndpointsRequireTheAdminRole() throws Exception {
		mockMvc.perform(get("/api/admin/overview")).andExpect(status().isUnauthorized());
		mockMvc.perform(get("/api/admin/overview").header(HttpHeaders.AUTHORIZATION, player.authHeader()))
			.andExpect(status().isForbidden());
		mockMvc.perform(delete("/api/admin/scores/1").header(HttpHeaders.AUTHORIZATION, player.authHeader()))
			.andExpect(status().isForbidden());
		mockMvc.perform(get("/api/admin/overview").header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isOk());
	}

	@Test
	void metricsEndpointsAreAdminOnlyButHealthIsPublic() throws Exception {
		mockMvc.perform(get("/actuator/health")).andExpect(status().isOk());
		mockMvc.perform(get("/actuator/prometheus")).andExpect(status().isUnauthorized());
		mockMvc.perform(get("/actuator/prometheus").header(HttpHeaders.AUTHORIZATION, player.authHeader()))
			.andExpect(status().isForbidden());
		mockMvc.perform(get("/actuator/metrics").header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isOk());
		// The endpoint index and app info are not public either
		mockMvc.perform(get("/actuator")).andExpect(status().isUnauthorized());
		mockMvc.perform(get("/actuator/info")).andExpect(status().isUnauthorized());
		// Health is public but never shows details (database, disk) to visitors
		mockMvc.perform(get("/actuator/health"))
			.andExpect(jsonPath("$.status").value("UP"))
			.andExpect(jsonPath("$.components").doesNotExist());
	}

	@Test
	void overviewCountsAcceptedAndRejectedScores() throws Exception {
		submit(player, 300, Duration.ofSeconds(30)).andExpect(status().isCreated());
		submit(player, 1001, Duration.ofSeconds(30)).andExpect(status().isUnprocessableContent()); // > max 1000

		mockMvc.perform(get("/api/admin/overview").header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.players").value(greaterThanOrEqualTo(2)))
			.andExpect(jsonPath("$.scores").value(greaterThanOrEqualTo(1)))
			.andExpect(jsonPath("$.scoresAccepted['hive-mind']").value(greaterThanOrEqualTo(1)))
			.andExpect(jsonPath("$.scoresRejected.over_max").value(greaterThanOrEqualTo(1)))
			.andExpect(jsonPath("$.serverStartedAt").exists());

		// Spring Boot turns off the Prometheus export in tests; the same meters are served by /actuator/metrics
		mockMvc.perform(get("/actuator/metrics/playstats.scores.rejected")
			.header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isOk())
			.andExpect(content().string(containsString("\"reason\"")));
	}

	@Test
	void recentScoresShowPaceAgainstTheGameLimit() throws Exception {
		long id = scoreId(submit(player, 600, Duration.ofSeconds(20))); // 30 points/s of 100 allowed

		mockMvc.perform(get("/api/admin/scores").param("game", GAME).param("limit", "200")
			.header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[?(@.id == %d)].username".formatted(id)).value(hasItem(player.username())))
			.andExpect(jsonPath("$[?(@.id == %d)].pace".formatted(id)).value(hasItem(0.3)));

		mockMvc.perform(get("/api/admin/scores").param("limit", "0")
			.header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isBadRequest());
	}

	@Test
	void removingAScoreTakesItOffTheLeaderboard() throws Exception {
		long id = scoreId(submit(player, 999, Duration.ofSeconds(60)));
		mockMvc.perform(get("/api/games/" + GAME + "/leaderboard").param("limit", "100"))
			.andExpect(jsonPath("$.entries[*].username").value(hasItem(player.username())));

		mockMvc.perform(delete("/api/admin/scores/" + id).header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isNoContent());

		mockMvc.perform(get("/api/games/" + GAME + "/leaderboard").param("limit", "100"))
			.andExpect(jsonPath("$.entries[*].username").value(not(hasItem(player.username()))));
		mockMvc.perform(delete("/api/admin/scores/" + id).header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isNotFound());
	}

	@Test
	void removingAllScoresOfAPlayer() throws Exception {
		submit(player, 100, Duration.ofSeconds(30)).andExpect(status().isCreated());
		submit(player, 200, Duration.ofSeconds(30)).andExpect(status().isCreated());

		mockMvc.perform(delete("/api/admin/players/%d/scores".formatted(player.id()))
			.header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.removed").value(2));

		mockMvc.perform(delete("/api/admin/players/999999999/scores")
			.header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(status().isNotFound());
	}

	@Test
	void configuredUsernamesArePromotedAtStartup() {
		new AdminBootstrap(adminRepository, new AdminProperties(List.of(" " + player.username().toUpperCase() + " ", "")))
			.promoteConfiguredAdmins();
		assertThat(playerRepository.findById(player.id()).orElseThrow().getRole().name()).isEqualTo("ADMIN");

		// Nothing configured: nothing happens
		new AdminBootstrap(adminRepository, new AdminProperties(null)).promoteConfiguredAdmins();
	}

	@Test
	void loginResponseShowsTheRole() throws Exception {
		mockMvc.perform(get("/api/players/me").header(HttpHeaders.AUTHORIZATION, admin.authHeader()))
			.andExpect(jsonPath("$.role").value("ADMIN"));
		mockMvc.perform(get("/api/players/me").header(HttpHeaders.AUTHORIZATION, player.authHeader()))
			.andExpect(jsonPath("$.role").value("PLAYER"));
	}

	private ResultActions submit(TestPlayer who, int score, Duration played) throws Exception {
		UUID sessionId = TestSessions.startedAgo(jdbcTemplate, GAME, who.id(), played);
		return mockMvc.perform(post("/api/games/" + GAME + "/scores")
			.header(HttpHeaders.AUTHORIZATION, who.authHeader())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"score": %d, "sessionId": "%s"}
					""".formatted(score, sessionId)));
	}

	private static long scoreId(ResultActions result) throws Exception {
		Number id = JsonPath.read(result.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),
				"$.id");
		return id.longValue();
	}

}
