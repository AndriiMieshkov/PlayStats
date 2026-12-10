package com.playstats.common;

import java.io.IOException;
import java.time.Clock;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * First line of defence against request floods on /api/**:
 * <ul>
 * <li>at most {@code requestsPerMinute} requests per client IP (429 + Retry-After)</li>
 * <li>request bodies limited to {@code maxBodyBytes}; bodies of unknown length are refused (413 / 411)</li>
 * </ul>
 * Endpoint-specific limits (logins, scores, events) apply on top of this. Large-scale DDoS protection belongs
 * at the hosting/CDN layer, not in the app.
 */
public class RequestGuardFilter extends OncePerRequestFilter {

	private final FixedWindowRateLimiter limiter;
	private final long maxBodyBytes;
	private final Runnable onRateLimited;

	/** @param onRateLimited called for every request refused by the rate limit (metrics) */
	public RequestGuardFilter(int requestsPerMinute, long maxBodyBytes, Clock clock, Runnable onRateLimited) {
		this.limiter = new FixedWindowRateLimiter(requestsPerMinute, clock);
		this.maxBodyBytes = maxBodyBytes;
		this.onRateLimited = onRateLimited;
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return !request.getRequestURI().startsWith("/api/");
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (!limiter.tryAcquire(request.getRemoteAddr())) {
			onRateLimited.run();
			response.setHeader(HttpHeaders.RETRY_AFTER, "60");
			reject(response, HttpStatus.TOO_MANY_REQUESTS, "Too many requests, slow down");
			return;
		}
		if (HttpMethod.POST.matches(request.getMethod())) {
			long length = request.getContentLengthLong();
			if (length < 0 && request.getHeader(HttpHeaders.TRANSFER_ENCODING) != null) {
				reject(response, HttpStatus.LENGTH_REQUIRED, "Content-Length is required");
				return;
			}
			if (length > maxBodyBytes) {
				reject(response, HttpStatus.CONTENT_TOO_LARGE, "Request body is too large");
				return;
			}
		}
		chain.doFilter(request, response);
	}

	/** Writes a minimal RFC 9457 problem body (runs before Spring MVC, so no @ExceptionHandler here). */
	private static void reject(HttpServletResponse response, HttpStatus status, String detail) throws IOException {
		response.setStatus(status.value());
		response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
		response.getWriter().write("{\"status\":%d,\"title\":\"%s\",\"detail\":\"%s\"}"
			.formatted(status.value(), status.getReasonPhrase(), detail));
	}

}
