package com.playstats.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RequestGuardFilterTest {

	private final RequestGuardFilter filter = new RequestGuardFilter(3, 100,
			Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC), () -> {
			});

	@Test
	void limitsRequestsPerClientIp() throws Exception {
		for (int i = 0; i < 3; i++) {
			assertThat(run(get("10.0.0.1")).getStatus()).isEqualTo(200);
		}
		MockHttpServletResponse blocked = run(get("10.0.0.1"));
		assertThat(blocked.getStatus()).isEqualTo(429);
		assertThat(blocked.getHeader("Retry-After")).isEqualTo("60");
		assertThat(blocked.getContentType()).isEqualTo("application/problem+json");
		assertThat(blocked.getContentAsString()).contains("\"status\":429");

		assertThat(run(get("10.0.0.2")).getStatus()).isEqualTo(200);
	}

	@Test
	void rejectsOversizedAndUnknownLengthBodies() throws Exception {
		MockHttpServletRequest big = post("10.0.1.1");
		big.setContent(new byte[101]);
		assertThat(run(big).getStatus()).isEqualTo(413);

		MockHttpServletRequest chunked = post("10.0.1.2");
		chunked.addHeader("Transfer-Encoding", "chunked");
		assertThat(run(chunked).getStatus()).isEqualTo(411);

		MockHttpServletRequest small = post("10.0.1.3");
		small.setContent(new byte[100]);
		assertThat(run(small).getStatus()).isEqualTo(200);
	}

	@Test
	void ignoresNonApiPaths() throws Exception {
		for (int i = 0; i < 10; i++) {
			MockHttpServletRequest docs = new MockHttpServletRequest("GET", "/swagger-ui/index.html");
			docs.setRemoteAddr("10.0.2.1");
			assertThat(run(docs).getStatus()).isEqualTo(200);
		}
	}

	private MockHttpServletResponse run(MockHttpServletRequest request) throws Exception {
		MockHttpServletResponse response = new MockHttpServletResponse();
		filter.doFilter(request, response, new MockFilterChain());
		return response;
	}

	private static MockHttpServletRequest get(String ip) {
		MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/games");
		request.setRemoteAddr(ip);
		return request;
	}

	private static MockHttpServletRequest post(String ip) {
		MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/games/x/events");
		request.setRemoteAddr(ip);
		return request;
	}

}
