package com.playstats.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.playstats.IntegrationTest;
import com.playstats.TestAuth;
import com.playstats.TestAuth.TestPlayer;
import com.playstats.TestSessions;
import com.playstats.auth.TokenService;

/**
 * Requests a cheater or attacker could craft by hand (browser extension, DevTools, curl).
 * Every one must be rejected without side effects or leaking internals.
 */
@IntegrationTest
class FakeRequestsTest {

	/** Same value as src/test/resources/application-test.yml. */
	private static final String TEST_SECRET = "test-secret-test-secret-test-secret-0123456789";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private TestPlayer player;

	@BeforeEach
	void setUp() throws Exception {
		player = TestAuth.registerPlayer(mockMvc);
	}

	// ---------- forged tokens ----------

	@Test
	void tamperedTokenPayloadIsRejected() throws Exception {
		// Swap the payload for one claiming to be player 1, keeping the original signature
		String[] parts = player.authHeader().substring("Bearer ".length()).split("\\.");
		String forgedPayload = base64Url("{\"iss\":\"playstats\",\"sub\":\"1\",\"exp\":9999999999}");
		expectRejected("Bearer " + parts[0] + "." + forgedPayload + "." + parts[2]);
	}

	@Test
	void tokenEditedToClaimAdminIsRejected() throws Exception {
		// A real player's token with "roles":["ADMIN"] written into the payload: the signature no longer matches
		String[] parts = player.authHeader().substring("Bearer ".length()).split("\\.");
		String forgedPayload = base64Url("{\"iss\":\"playstats\",\"sub\":\"%d\",\"roles\":[\"ADMIN\"],\"exp\":9999999999}"
			.formatted(player.id()));
		mockMvc.perform(get("/api/admin/overview")
			.header(HttpHeaders.AUTHORIZATION, "Bearer " + parts[0] + "." + forgedPayload + "." + parts[2]))
			.andExpect(status().isUnauthorized());
		// The genuine token of the same player is valid but has no admin role
		mockMvc.perform(get("/api/admin/overview").header(HttpHeaders.AUTHORIZATION, player.authHeader()))
			.andExpect(status().isForbidden());
	}

	@Test
	void unsignedAlgNoneTokenIsRejected() throws Exception {
		String header = base64Url("{\"alg\":\"none\",\"typ\":\"JWT\"}");
		String payload = base64Url("{\"iss\":\"playstats\",\"sub\":\"" + player.id() + "\",\"exp\":9999999999}");
		expectRejected("Bearer " + header + "." + payload + ".");
	}

	@Test
	void tokenSignedWithAnotherSecretIsRejected() throws Exception {
		expectRejected(sign("another-secret-another-secret-another-secret!", TokenService.ISSUER,
				Instant.now().plusSeconds(600)));
	}

	@Test
	void expiredTokenIsRejected() throws Exception {
		expectRejected(sign(TEST_SECRET, TokenService.ISSUER, Instant.now().minusSeconds(600)));
	}

	@Test
	void tokenFromAnotherIssuerIsRejected() throws Exception {
		expectRejected(sign(TEST_SECRET, "someone-else", Instant.now().plusSeconds(600)));
	}

	@Test
	void validlySignedTokenIsAccepted() throws Exception {
		// Control case: proves the forged tokens above fail for the right reason
		mockMvc.perform(get("/api/players/me")
			.header(HttpHeaders.AUTHORIZATION, sign(TEST_SECRET, TokenService.ISSUER, Instant.now().plusSeconds(600))))
			.andExpect(status().isOk());
	}

	// ---------- faked game results ----------

	@Test
	void clientReportedDurationIsIgnored() throws Exception {
		// Session really started 1 s ago; claiming 10 minutes must not make a big score plausible
		UUID session = TestSessions.startedAgo(jdbcTemplate, "stack-tower", player.id(), Duration.ofSeconds(1));
		submitScore("""
				{"score": 900, "sessionId": "%s", "durationMs": 600000}
				""".formatted(session))
			.andExpect(status().isUnprocessableContent());
	}

	@Test
	void scoreForAnotherPlayerCannotBeInjected() throws Exception {
		// Extra fields like playerId are ignored; the player always comes from the verified token
		UUID session = TestSessions.startedAgo(jdbcTemplate, "stack-tower", player.id(), Duration.ofSeconds(30));
		submitScore("""
				{"score": 50, "sessionId": "%s", "playerId": 1}
				""".formatted(session))
			.andExpect(status().isCreated());
		Long owner = jdbcTemplate.queryForObject("SELECT player_id FROM scores WHERE session_id = ?", Long.class,
				session);
		assertThat(owner).isEqualTo(player.id());
	}

	// ---------- malformed requests ----------

	@Test
	void malformedJsonIsBadRequestWithoutInternals() throws Exception {
		submitScore("{\"score\": 50, \"sessionId\": ")
			.andExpect(status().isBadRequest())
			.andExpect(content().string(not(containsString("Exception"))))
			.andExpect(content().string(not(containsString("jackson"))));
	}

	@Test
	void wrongContentTypeIsRejected() throws Exception {
		mockMvc.perform(post("/api/auth/login")
			.contentType(MediaType.TEXT_PLAIN)
			.content("username=a&password=b"))
			.andExpect(status().isUnsupportedMediaType());
	}

	@Test
	void injectionInPathIsJustAnUnknownGame() throws Exception {
		Integer before = jdbcTemplate.queryForObject("SELECT count(*) FROM games", Integer.class);
		mockMvc.perform(get("/api/games/{slug}/leaderboard", "x' OR '1'='1"))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.detail").value("Game not found: x' OR '1'='1"));
		Integer games = jdbcTemplate.queryForObject("SELECT count(*) FROM games", Integer.class);
		assertThat(games).isEqualTo(before).isPositive();
	}

	@Test
	void queenBeesScoreCannotBeTypedIn() throws Exception {
		// A plausible score for a real session, but the server never saw the boards solved
		UUID session = TestSessions.startedAgo(jdbcTemplate, "queen-bees", player.id(), Duration.ofMinutes(10));
		mockMvc.perform(post("/api/games/queen-bees/scores")
			.header(HttpHeaders.AUTHORIZATION, player.authHeader())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"score\": 3000, \"sessionId\": \"%s\"}".formatted(session)))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Solve all 3 boards before saving a score"));
	}

	// ---------- helpers ----------

	private void expectRejected(String authorization) throws Exception {
		mockMvc.perform(get("/api/players/me").header(HttpHeaders.AUTHORIZATION, authorization))
			.andExpect(status().isUnauthorized());
		UUID session = TestSessions.startedAgo(jdbcTemplate, "stack-tower", player.id(), Duration.ofSeconds(30));
		mockMvc.perform(post("/api/games/stack-tower/scores")
			.header(HttpHeaders.AUTHORIZATION, authorization)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"score\": 50, \"sessionId\": \"%s\"}".formatted(session)))
			.andExpect(status().isUnauthorized());
	}

	private ResultActions submitScore(String json) throws Exception {
		return mockMvc.perform(post("/api/games/stack-tower/scores")
			.header(HttpHeaders.AUTHORIZATION, player.authHeader())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private String sign(String secret, String issuer, Instant expiresAt) throws Exception {
		JWTClaimsSet claims = new JWTClaimsSet.Builder()
			.issuer(issuer)
			.subject(String.valueOf(player.id()))
			.issueTime(Date.from(expiresAt.minusSeconds(3600)))
			.expirationTime(Date.from(expiresAt))
			.build();
		SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
		jwt.sign(new MACSigner(secret.getBytes(StandardCharsets.UTF_8)));
		return "Bearer " + jwt.serialize();
	}

	private static String base64Url(String json) {
		return Base64.getUrlEncoder().withoutPadding().encodeToString(json.getBytes(StandardCharsets.UTF_8));
	}

}
