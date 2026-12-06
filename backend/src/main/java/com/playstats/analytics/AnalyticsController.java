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

@RestController
public class AnalyticsController {

	private final AnalyticsService analyticsService;

	public AnalyticsController(AnalyticsService analyticsService) {
		this.analyticsService = analyticsService;
	}

	/** Open to anonymous players; a valid bearer token links the event to the player. */
	@PostMapping("/api/games/{slug}/events")
	@ResponseStatus(HttpStatus.ACCEPTED)
	public void record(@PathVariable String slug, @Valid @RequestBody EventRequest request,
			@AuthenticationPrincipal Jwt jwt, HttpServletRequest httpRequest) {
		Long playerId = jwt == null ? null : Long.valueOf(jwt.getSubject());
		analyticsService.record(slug, request, playerId, httpRequest.getRemoteAddr());
	}

	@GetMapping("/api/games/{slug}/stats")
	public StatsResponse stats(@PathVariable String slug,
			@RequestParam(defaultValue = "30") @Min(1) @Max(365) int days) {
		return analyticsService.stats(slug, days);
	}

}
