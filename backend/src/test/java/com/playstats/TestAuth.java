package com.playstats;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

/** Test helper for getting an authenticated player. */
public final class TestAuth {

	private TestAuth() {
	}

	/** @param authHeader value for the {@code Authorization} header */
	public record TestPlayer(String username, String authHeader) {
	}

	/** Registers a fresh player and returns an {@code Authorization} header value for it. */
	public static String registerNewPlayer(MockMvc mockMvc) throws Exception {
		return registerPlayer(mockMvc).authHeader();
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
		return new TestPlayer(username, "Bearer " + JsonPath.read(body, "$.token"));
	}

}
