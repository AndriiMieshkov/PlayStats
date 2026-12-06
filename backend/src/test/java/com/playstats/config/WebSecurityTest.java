package com.playstats.config;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;

import com.playstats.IntegrationTest;

/** CORS and HTTP security headers. Allowed origins come from the defaults in application.yml. */
@IntegrationTest
class WebSecurityTest {

	private static final String DASHBOARD = "http://localhost:5173";
	private static final String GAMES = "http://localhost:5500";

	@Autowired
	private MockMvc mockMvc;

	@Test
	void preflightFromAllowedOriginsSucceeds() throws Exception {
		for (String origin : new String[] { DASHBOARD, GAMES }) {
			mockMvc.perform(options("/api/games/stack-tower/scores")
				.header(HttpHeaders.ORIGIN, origin)
				.header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
				.header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type"))
				.andExpect(status().isOk())
				.andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin))
				.andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));
		}
	}

	@Test
	void preflightFromUnknownOriginIsRejected() throws Exception {
		mockMvc.perform(options("/api/games")
			.header(HttpHeaders.ORIGIN, "https://evil.example")
			.header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
			.andExpect(status().isForbidden())
			.andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
	}

	@Test
	void unusedMethodsAreNotAllowedCrossOrigin() throws Exception {
		mockMvc.perform(options("/api/games")
			.header(HttpHeaders.ORIGIN, DASHBOARD)
			.header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "DELETE"))
			.andExpect(status().isForbidden());
	}

	@Test
	void responsesCarrySecurityHeaders() throws Exception {
		mockMvc.perform(get("/api/health"))
			.andExpect(header().string("X-Content-Type-Options", "nosniff"))
			.andExpect(header().string("X-Frame-Options", "DENY"))
			.andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")));
	}

	@Test
	void errorsDoNotLeakInternals() throws Exception {
		// Unknown route without a token: 401 problem JSON, no stack trace or exception class
		mockMvc.perform(get("/api/does-not-exist"))
			.andExpect(status().isUnauthorized())
			.andExpect(content().string(not(containsString("Exception"))));
	}

}
