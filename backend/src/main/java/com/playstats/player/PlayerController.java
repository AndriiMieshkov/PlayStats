package com.playstats.player;

import static com.playstats.config.OpenApiConfig.BEARER_AUTH;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Players")
@RequestMapping("/api/players")
public class PlayerController {

	private final PlayerRepository playerRepository;

	public PlayerController(PlayerRepository playerRepository) {
		this.playerRepository = playerRepository;
	}

	@Operation(summary = "Current player", security = @SecurityRequirement(name = BEARER_AUTH))
	@GetMapping("/me")
	public PlayerResponse me(@AuthenticationPrincipal Jwt jwt) {
		Long playerId = Long.valueOf(jwt.getSubject());
		return playerRepository.findById(playerId)
			.map(PlayerResponse::from)
			// Token is valid but the account no longer exists
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Player not found"));
	}

}
