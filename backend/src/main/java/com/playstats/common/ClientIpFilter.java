package com.playstats.common;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Makes {@code request.getRemoteAddr()} return the visitor's real IP when the app runs behind edge proxies, so
 * per-IP rate limits count each visitor separately.
 * <p>
 * Configure {@code CLIENT_IP_HEADER} with a <b>single-value</b> header that the edge overwrites on every request
 * (e.g. Cloudflare's {@code CF-Connecting-IP}). Never use a header a client can fully control. Without the setting,
 * or when the header is missing, the connection's address is kept.
 * <p>
 * {@code CLIENT_IP_DEBUG=true} logs the candidate headers for the first few requests, to find the right one.
 */
public class ClientIpFilter extends OncePerRequestFilter {

	private static final Log log = LogFactory.getLog(ClientIpFilter.class);
	private static final Pattern IP = Pattern.compile("^[0-9A-Fa-f.:]{2,45}$");
	private static final List<String> CANDIDATES = List.of("X-Forwarded-For", "X-Real-IP", "CF-Connecting-IP",
			"True-Client-IP", "X-Client-IP", "Fly-Client-IP");
	private static final int DEBUG_REQUESTS = 10;

	private final String header;
	private final boolean debug;
	private final AtomicInteger debugged = new AtomicInteger();

	public ClientIpFilter(String header, boolean debug) {
		this.header = StringUtils.hasText(header) ? header.trim() : null;
		this.debug = debug;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (debug && debugged.getAndIncrement() < DEBUG_REQUESTS) {
			StringBuilder line = new StringBuilder("Client IP debug: remoteAddr=").append(request.getRemoteAddr());
			for (String name : CANDIDATES) {
				line.append(", ").append(name).append('=').append(request.getHeader(name));
			}
			log.info(line);
		}
		String clientIp = header == null ? null : request.getHeader(header);
		if (clientIp == null || !IP.matcher(clientIp.trim()).matches()) {
			chain.doFilter(request, response);
			return;
		}
		String ip = clientIp.trim();
		chain.doFilter(new HttpServletRequestWrapper(request) {
			@Override
			public String getRemoteAddr() {
				return ip;
			}
		}, response);
	}

}
