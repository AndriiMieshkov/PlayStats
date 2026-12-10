package com.playstats.common;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Gives every request an id and logs one line per API request (method, path, status, duration).
 * <p>
 * The id comes from a well-formed {@code X-Request-Id} header (so a proxy's id can be followed end to end) or is
 * generated, is returned in the response header and is put in the logging MDC, so every log line written while
 * handling the request carries it. With structured logging (LOG_FORMAT=ecs) it becomes a JSON field.
 * Client IPs are deliberately not logged.
 */
public class RequestLoggingFilter extends OncePerRequestFilter {

	public static final String HEADER = "X-Request-Id";
	public static final String MDC_KEY = "requestId";
	private static final Pattern VALID_ID = Pattern.compile("[A-Za-z0-9-]{8,64}");
	private static final Logger log = LoggerFactory.getLogger(RequestLoggingFilter.class);

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String incoming = request.getHeader(HEADER);
		String requestId = incoming != null && VALID_ID.matcher(incoming).matches() ? incoming
				: UUID.randomUUID().toString();
		response.setHeader(HEADER, requestId);
		MDC.put(MDC_KEY, requestId);
		long started = System.nanoTime();
		try {
			chain.doFilter(request, response);
		}
		finally {
			String path = request.getRequestURI();
			if (path.startsWith("/api/") && !path.equals("/api/health")) {
				log.atInfo()
					.addKeyValue("method", request.getMethod())
					.addKeyValue("path", path)
					.addKeyValue("status", response.getStatus())
					.addKeyValue("durationMs", (System.nanoTime() - started) / 1_000_000)
					.log("{} {} -> {}", request.getMethod(), path, response.getStatus());
			}
			MDC.remove(MDC_KEY);
		}
	}

}
