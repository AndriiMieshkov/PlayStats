package com.playstats.live;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.playstats.IntegrationTest;
import com.playstats.TestAuth;
import com.playstats.TestAuth.TestPlayer;
import com.playstats.TestSessions;

/** Each test connects from its own made-up IP so the per-IP stream limit doesn't leak between tests. */
@IntegrationTest
class LiveUpdatesIntegrationTest {

	private static final String GAME = "memory-flip"; // max 5000, min 8 s, 600 points/s

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Test
	void savedScoreIsPushedToViewersOfThatGame() throws Exception {
		MockHttpServletResponse stream = open(GAME, "10.0.0.1");
		MockHttpServletResponse otherGame = open("stack-tower", "10.0.0.1");
		TestPlayer player = TestAuth.registerPlayer(mockMvc);

		UUID sessionId = TestSessions.startedAgo(jdbcTemplate, GAME, player.id(), Duration.ofSeconds(30));
		mockMvc.perform(post("/api/games/" + GAME + "/scores")
			.header(HttpHeaders.AUTHORIZATION, player.authHeader())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"score": 3210, "sessionId": "%s"}
					""".formatted(sessionId)))
			.andExpect(status().isCreated());

		awaitContent(stream, "\"username\":\"" + player.username() + "\"");
		assertThat(stream.getContentAsString()).contains("event:score").contains("\"score\":3210");
		assertThat(otherGame.getContentAsString()).doesNotContain(player.username());
		// Viewers learn only what leaderboards already show: never the session id (it could be scored) or an email
		assertThat(stream.getContentAsString()).doesNotContain(sessionId.toString()).doesNotContain("@");
	}

	@Test
	void newSessionsArePushedButProgressStepsAreNot() throws Exception {
		MockHttpServletResponse stream = open(GAME, "10.0.0.2");
		UUID sessionId = UUID.randomUUID();
		sendEvent("""
				{"sessionId": "%s", "type": "progress", "step": 1}
				""".formatted(sessionId));
		sendEvent("""
				{"sessionId": "%s", "type": "quit"}
				""".formatted(sessionId));

		awaitContent(stream, "{\"type\":\"quit\"}");
		assertThat(stream.getContentAsString()).contains("event:activity").doesNotContain("progress");
	}

	@Test
	void streamsAreLimitedPerIp() throws Exception {
		for (int i = 0; i < 5; i++) {
			open(GAME, "10.0.0.3");
		}
		mockMvc.perform(live(GAME, "10.0.0.3"))
			.andExpect(status().isTooManyRequests())
			.andExpect(header().exists(HttpHeaders.RETRY_AFTER));
	}

	@Test
	void unknownGameIsNotFound() throws Exception {
		mockMvc.perform(live("no-such-game", "10.0.0.4")).andExpect(status().isNotFound());
	}

	private MockHttpServletResponse open(String game, String ip) throws Exception {
		MockHttpServletResponse response = mockMvc.perform(live(game, ip))
			.andExpect(request().asyncStarted())
			.andReturn()
			.getResponse();
		assertThat(response.getContentType()).startsWith(MediaType.TEXT_EVENT_STREAM_VALUE);
		assertThat(response.getContentAsString()).contains(":connected");
		return response;
	}

	private static MockHttpServletRequestBuilder live(String game, String ip) {
		return get("/api/games/" + game + "/live").with(request -> {
			request.setRemoteAddr(ip);
			return request;
		});
	}

	private void sendEvent(String body) throws Exception {
		mockMvc.perform(post("/api/games/" + GAME + "/events").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isAccepted());
	}

	/** Events are sent from a background thread after the transaction commits. */
	private static void awaitContent(MockHttpServletResponse response, String expected) throws Exception {
		Instant deadline = Instant.now().plusSeconds(5);
		while (!response.getContentAsString().contains(expected)) {
			assertThat(Instant.now()).as("waiting for %s in %s", expected, response.getContentAsString())
				.isBefore(deadline);
			Thread.sleep(20);
		}
	}

}
