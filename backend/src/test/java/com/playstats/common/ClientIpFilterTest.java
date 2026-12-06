package com.playstats.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import jakarta.servlet.FilterChain;

class ClientIpFilterTest {

	@Test
	void usesTheConfiguredHeader() throws Exception {
		assertThat(seenIp(new ClientIpFilter("CF-Connecting-IP", false), "203.0.113.9")).isEqualTo("203.0.113.9");
		assertThat(seenIp(new ClientIpFilter("CF-Connecting-IP", false), "2001:db8::1")).isEqualTo("2001:db8::1");
	}

	@Test
	void keepsTheConnectionAddressWithoutConfigOrHeader() throws Exception {
		assertThat(seenIp(new ClientIpFilter("", false), "203.0.113.9")).isEqualTo("10.0.0.5");
		assertThat(seenIp(new ClientIpFilter("CF-Connecting-IP", false), null)).isEqualTo("10.0.0.5");
	}

	@Test
	void ignoresValuesThatAreNotASingleIp() throws Exception {
		ClientIpFilter filter = new ClientIpFilter("CF-Connecting-IP", false);
		assertThat(seenIp(filter, "1.2.3.4, 5.6.7.8")).isEqualTo("10.0.0.5");
		assertThat(seenIp(filter, "<script>")).isEqualTo("10.0.0.5");
	}

	private static String seenIp(ClientIpFilter filter, String headerValue) throws Exception {
		MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/games");
		request.setRemoteAddr("10.0.0.5");
		if (headerValue != null) {
			request.addHeader("CF-Connecting-IP", headerValue);
		}
		AtomicReference<String> seen = new AtomicReference<>();
		FilterChain chain = (req, res) -> seen.set(req.getRemoteAddr());
		filter.doFilter(request, new MockHttpServletResponse(), chain);
		return seen.get();
	}

}
