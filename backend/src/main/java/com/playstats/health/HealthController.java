package com.playstats.health;

import java.time.Instant;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Health")
@RequestMapping("/api")
public class HealthController {

	public record HealthResponse(String status, String service, Instant timestamp) {
	}

	@Operation(summary = "Service status")
	@GetMapping("/health")
	public HealthResponse health() {
		return new HealthResponse("UP", "playstats", Instant.now());
	}

}
