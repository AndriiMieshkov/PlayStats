package com.playstats.analytics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.playstats.IntegrationTest;
import com.playstats.RateLimitWindow;
import com.playstats.TestAuth;
import com.playstats.TestAuth.TestPlayer;

@IntegrationTest
class EventIntegrationTest {

	private static final String GAME = "stack-tower";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	/** Each test gets its own client IP so the per-IP rate limit doesn't leak between tests. */
	private String clientIp;

	@BeforeEach
	void setUp() {
		clientIp = randomIp();
	}

	@Test
	void anonymousEventIsRecordedWithoutPlayer() throws Exception {
		UUID session = UUID.randomUUID();
		send(event(session, "start", null)).andExpect(status().isAccepted());

		assertThat(jdbcTemplate.queryForObject(
				"SELECT player_id FROM events WHERE session_id = ?", Long.class, session)).isNull();
	}

	@Test
	void authenticatedEventIsLinkedToPlayer() throws Exception {
		TestPlayer player = TestAuth.registerPlayer(mockMvc);
		UUID session = UUID.randomUUID();
		send(event(session, "progress", 3).header(HttpHeaders.AUTHORIZATION, player.authHeader()))
			.andExpect(status().isAccepted());

		String username = jdbcTemplate.queryForObject("""
				SELECT p.username FROM events e JOIN players p ON p.id = e.player_id WHERE e.session_id = ?
				""", String.class, session);
		assertThat(username).isEqualTo(player.username());
	}

	@Test
	void resentEventsAreStoredOnce() throws Exception {
		UUID session = UUID.randomUUID();
		for (int i = 0; i < 3; i++) {
			send(event(session, "start", null)).andExpect(status().isAccepted());
			send(event(session, "progress", 2)).andExpect(status().isAccepted());
		}
		send(event(session, "progress", 3)).andExpect(status().isAccepted());

		assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM events WHERE session_id = ?", Integer.class,
				session)).isEqualTo(3); // start, step 2, step 3
	}

	@Test
	void invalidEventsAreRejected() throws Exception {
		send(event(UUID.randomUUID(), "jump", null))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.type").exists());
		send(event(UUID.randomUUID(), "progress", null))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.step").exists());
		send(event(UUID.randomUUID(), "finish", 2))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.step").exists());
		send(post("/api/games/{slug}/events", GAME).contentType(MediaType.APPLICATION_JSON)
			.content("{\"type\": \"start\"}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.sessionId").exists());
	}

	@Test
	void unknownGameIsNotFound() throws Exception {
		send(post("/api/games/{slug}/events", "no-such-game").contentType(MediaType.APPLICATION_JSON)
			.content("{\"sessionId\": \"%s\", \"type\": \"start\"}".formatted(UUID.randomUUID())))
			.andExpect(status().isNotFound());
	}

	@Test
	void eventsAreRateLimitedPerClientIp() throws Exception {
		RateLimitWindow.awaitFreshWindow();
		UUID session = UUID.randomUUID();
		for (int i = 0; i < 20; i++) {
			send(event(session, "progress", i + 1)).andExpect(status().isAccepted());
		}
		send(event(session, "quit", null)).andExpect(status().isTooManyRequests());

		clientIp = randomIp();
		send(event(session, "quit", null)).andExpect(status().isAccepted());
	}

	private MockHttpServletRequestBuilder event(UUID session, String type, Integer step) {
		String stepJson = step == null ? "" : ", \"step\": " + step;
		return post("/api/games/{slug}/events", GAME)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"sessionId\": \"%s\", \"type\": \"%s\"%s}".formatted(session, type, stepJson));
	}

	private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
		return mockMvc.perform(request.with(r -> {
			r.setRemoteAddr(clientIp);
			return r;
		}));
	}

	private static String randomIp() {
		ThreadLocalRandom random = ThreadLocalRandom.current();
		return "10.%d.%d.%d".formatted(random.nextInt(256), random.nextInt(256), random.nextInt(1, 255));
	}

}
