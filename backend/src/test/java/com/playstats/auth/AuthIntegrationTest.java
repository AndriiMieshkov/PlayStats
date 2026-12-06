package com.playstats.auth;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.emptyOrNullString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.jayway.jsonpath.JsonPath;
import com.playstats.IntegrationTest;
import com.playstats.RateLimitWindow;

@IntegrationTest
class AuthIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Test
	void registerReturnsTokenThatAuthenticatesMe() throws Exception {
		String username = uniqueUsername();
		String body = register(username, username + "@Example.com", "password123")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.token").value(not(emptyOrNullString())))
			.andExpect(jsonPath("$.player.username").value(username))
			.andExpect(jsonPath("$.player.email").value(username.toLowerCase() + "@example.com"))
			.andExpect(jsonPath("$.player.passwordHash").doesNotExist())
			.andReturn().getResponse().getContentAsString();

		mockMvc.perform(get("/api/players/me").header(HttpHeaders.AUTHORIZATION, bearer(body)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.username").value(username));
	}

	@Test
	void loginWithCorrectPasswordReturnsToken() throws Exception {
		String username = uniqueUsername();
		register(username, username + "@example.com", "password123").andExpect(status().isCreated());

		login(username, "password123")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.token").value(not(emptyOrNullString())))
			.andExpect(jsonPath("$.player.username").value(username));
	}

	@Test
	void loginWithWrongPasswordIsUnauthorized() throws Exception {
		String username = uniqueUsername();
		register(username, username + "@example.com", "password123").andExpect(status().isCreated());

		login(username, "wrong-password").andExpect(status().isUnauthorized());
		login("no_such_player", "password123").andExpect(status().isUnauthorized());
	}

	@Test
	void duplicateUsernameOrEmailIsConflict() throws Exception {
		String username = uniqueUsername();
		register(username, username + "@example.com", "password123").andExpect(status().isCreated());

		register(username, "other_" + username + "@example.com", "password123")
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value("Username is already taken"));
		register("other_" + username, username.toUpperCase() + "@example.com", "password123")
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value("Email is already registered"));
	}

	@Test
	void usernamesAreCaseInsensitive() throws Exception {
		String username = "Case_" + uniqueUsername();
		register(username, username + "@example.com", "password123").andExpect(status().isCreated());

		register(username.toLowerCase(), "other_" + username + "@example.com", "password123")
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value("Username is already taken"));
		// Login works with any casing and returns the name as registered
		login(username.toUpperCase(), "password123")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.player.username").value(username));
	}

	@Test
	void invalidRegistrationReturnsFieldErrors() throws Exception {
		register("a!", "not-an-email", "short")
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.username").exists())
			.andExpect(jsonPath("$.errors.email").exists())
			.andExpect(jsonPath("$.errors.password").exists());
	}

	@Test
	void passwordsOver72BytesAreRejectedNotCrashing() throws Exception {
		// 40 UTF-16 chars (passes a character-length check) but 80 bytes; BCrypt only supports 72
		String longPassword = "\uD83D\uDD12".repeat(20);
		String username = uniqueUsername();
		register(username, username + "@example.com", longPassword)
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.password").exists());

		register(username, username + "@example.com", "password123").andExpect(status().isCreated());
		login(username, longPassword).andExpect(status().isUnauthorized());
	}

	@Test
	void loginIsRateLimitedPerClientIp() throws Exception {
		RateLimitWindow.awaitFreshWindow();
		String ip = "10.99.0." + (int) (Math.random() * 250 + 1);
		for (int i = 0; i < 10; i++) {
			mockMvc.perform(loginRequest("nobody_" + i, "wrong-password").with(remoteAddr(ip)))
				.andExpect(status().isUnauthorized());
		}
		mockMvc.perform(loginRequest("nobody", "wrong-password").with(remoteAddr(ip)))
			.andExpect(status().isTooManyRequests());
		// Other clients are unaffected
		mockMvc.perform(loginRequest("nobody", "wrong-password").with(remoteAddr(ip + "1")))
			.andExpect(status().isUnauthorized());
	}

	@Test
	void meRequiresValidToken() throws Exception {
		mockMvc.perform(get("/api/players/me")).andExpect(status().isUnauthorized());
		mockMvc.perform(get("/api/players/me").header(HttpHeaders.AUTHORIZATION, "Bearer not.a.jwt"))
			.andExpect(status().isUnauthorized());
	}

	private ResultActions register(String username, String email, String password) throws Exception {
		return mockMvc.perform(post("/api/auth/register")
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"username": "%s", "email": "%s", "password": "%s"}
					""".formatted(username, email, password)));
	}

	private ResultActions login(String username, String password) throws Exception {
		return mockMvc.perform(loginRequest(username, password));
	}

	private static MockHttpServletRequestBuilder loginRequest(String username, String password) {
		return post("/api/auth/login")
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"username": "%s", "password": "%s"}
					""".formatted(username, password));
	}

	private static RequestPostProcessor remoteAddr(String ip) {
		return request -> {
			request.setRemoteAddr(ip);
			return request;
		};
	}

	private static String bearer(String authResponseJson) {
		return "Bearer " + JsonPath.read(authResponseJson, "$.token");
	}

	private static String uniqueUsername() {
		return "p_" + UUID.randomUUID().toString().substring(0, 8);
	}

}
