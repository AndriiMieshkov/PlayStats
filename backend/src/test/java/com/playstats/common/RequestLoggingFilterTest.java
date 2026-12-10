package com.playstats.common;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;

import com.playstats.IntegrationTest;

@IntegrationTest
class RequestLoggingFilterTest {

	private static final String UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

	@Autowired
	private MockMvc mockMvc;

	@Test
	void everyResponseGetsARequestId() throws Exception {
		mockMvc.perform(get("/api/games"))
			.andExpect(header().string(RequestLoggingFilter.HEADER, matchesPattern(UUID_PATTERN)));
		mockMvc.perform(get("/api/games/no-such-game/stats")) // errors too, so a user can quote it
			.andExpect(header().string(RequestLoggingFilter.HEADER, matchesPattern(UUID_PATTERN)));
	}

	@Test
	void wellFormedIncomingIdIsKeptAndOthersAreReplaced() throws Exception {
		mockMvc.perform(get("/api/games").header(RequestLoggingFilter.HEADER, "edge-1234abcd"))
			.andExpect(header().string(RequestLoggingFilter.HEADER, "edge-1234abcd"));
		mockMvc.perform(get("/api/games").header(RequestLoggingFilter.HEADER, "bad id\r\nSet-Cookie: x=1"))
			.andExpect(header().string(RequestLoggingFilter.HEADER, matchesPattern(UUID_PATTERN)));
	}

	@Test
	void browsersMayReadTheRequestId() throws Exception {
		mockMvc.perform(get("/api/games").header(HttpHeaders.ORIGIN, "http://localhost:5173"))
			.andExpect(header().string(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS,
					containsString(RequestLoggingFilter.HEADER)));
	}

}
