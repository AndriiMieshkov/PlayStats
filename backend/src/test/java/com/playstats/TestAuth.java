package com.playstats;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;
import com.playstats.auth.TokenService;
import com.playstats.player.PlayerRepository;

/** Test helper for getting an authenticated player. */
public final class TestAuth {

	private TestAuth() {
	}

	/** @param authHeader value for the {@code Authorization} header */
	public record TestPlayer(long id, String username, String authHeader) {
	}

	/** Registers a fresh player with a random username. */
	public static TestPlayer registerPlayer(MockMvc mockMvc) throws Exception {
		String username = "p_" + UUID.randomUUID().toString().substring(0, 8);
		String body = mockMvc.perform(post("/api/auth/register")
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"username": "%s", "email": "%s@example.com", "password": "password123"}
					""".formatted(username, username)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		Number id = JsonPath.read(body, "$.player.id");
		return new TestPlayer(id.longValue(), username, "Bearer " + JsonPath.read(body, "$.token"));
	}

	/**
	 * Registers a player, makes it an admin and issues a token carrying the role (directly, to stay clear of the
	 * login rate limit that other tests exercise).
	 */
	public static TestPlayer registerAdmin(MockMvc mockMvc, JdbcTemplate jdbc, PlayerRepository players,
			TokenService tokens) throws Exception {
		TestPlayer player = registerPlayer(mockMvc);
		jdbc.update("UPDATE players SET role = 'ADMIN' WHERE id = ?", player.id());
		String token = tokens.issue(players.findById(player.id()).orElseThrow()).value();
		return new TestPlayer(player.id(), player.username(), "Bearer " + token);
	}

}
