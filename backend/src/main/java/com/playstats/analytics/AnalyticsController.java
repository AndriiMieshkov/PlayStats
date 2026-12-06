package com.playstats.analytics;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.playstats.analytics.AnalyticsDtos.EventRequest;
import com.playstats.analytics.AnalyticsDtos.StatsResponse;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Analytics")
public class AnalyticsController {

	private final AnalyticsService analyticsService;

	public AnalyticsController(AnalyticsService analyticsService) {
		this.analyticsService = analyticsService;
	}

	@Operation(summary = "Record a gameplay event",
			description = "Works without a token. If a bearer token is sent, the event is linked to that player. "
					+ "Group events of one play with the same sessionId. Rate-limited per client IP.")
	@ApiResponse(responseCode = "202", description = "Event recorded")
	@ApiResponse(responseCode = "400", description = "Invalid event")
	@ApiResponse(responseCode = "404", description = "Unknown game")
	@ApiResponse(responseCode = "429", description = "Too many events from this IP")
	@PostMapping("/api/games/{slug}/events")
	@ResponseStatus(HttpStatus.ACCEPTED)
	public void record(@PathVariable String slug, @Valid @RequestBody EventRequest request,
			@AuthenticationPrincipal Jwt jwt, HttpServletRequest httpRequest) {
		Long playerId = jwt == null ? null : Long.valueOf(jwt.getSubject());
		analyticsService.record(slug, request, playerId, httpRequest.getRemoteAddr());
	}

	@Operation(summary = "Game stats",
			description = "Sessions, completion rate, average session length, unique players, plays per UTC day "
					+ "and a start → steps → finish drop-off funnel.")
	@GetMapping("/api/games/{slug}/stats")
	public StatsResponse stats(@PathVariable String slug,
			@Parameter(description = "Window in days, ending today (UTC), 1–365")
			@RequestParam(defaultValue = "30") @Min(1) @Max(365) int days) {
		return analyticsService.stats(slug, days);
	}

}
