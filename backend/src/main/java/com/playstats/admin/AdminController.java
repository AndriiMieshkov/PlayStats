package com.playstats.admin;

import static com.playstats.config.OpenApiConfig.BEARER_AUTH;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.playstats.admin.AdminDtos.AdminScore;
import com.playstats.admin.AdminDtos.Overview;
import com.playstats.admin.AdminDtos.RemovedScores;
import com.playstats.admin.AdminService.AdminIdentity;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Moderation and monitoring for players with the ADMIN role (enforced in SecurityConfig). */
@RestController
@Tag(name = "Admin")
@SecurityRequirement(name = BEARER_AUTH)
@ApiResponse(responseCode = "401", description = "Missing or invalid token")
@ApiResponse(responseCode = "403", description = "Not an admin")
@RequestMapping("/api/admin")
public class AdminController {

	private final AdminService adminService;

	public AdminController(AdminService adminService) {
		this.adminService = adminService;
	}

	@Operation(summary = "Overview",
			description = "Database totals, open live streams, and counters since the last restart: accepted "
					+ "scores per game, rejected scores per reason and rate-limit hits per limiter.")
	@ApiResponse(responseCode = "200", description = "Overview")
	@GetMapping("/overview")
	public Overview overview() {
		return adminService.overview();
	}

	@Operation(summary = "Recent scores",
			description = "Newest first. `pace` is the score rate as a share of the game's limit (1.0 = the fastest "
					+ "the server accepts).")
	@ApiResponse(responseCode = "200", description = "Scores")
	@ApiResponse(responseCode = "400", description = "Invalid limit")
	@GetMapping("/scores")
	public List<AdminScore> recentScores(
			@Parameter(description = "Game slug; all games if omitted") @RequestParam(required = false) String game,
			@Parameter(description = "1–200") @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
		return adminService.recentScores(game, limit);
	}

	@Operation(summary = "Remove a score", description = "For cheated or broken scores. Logged to the audit log.")
	@ApiResponse(responseCode = "204", description = "Removed")
	@ApiResponse(responseCode = "404", description = "Unknown score")
	@DeleteMapping("/scores/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void removeScore(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
		adminService.removeScore(id, identity(jwt));
	}

	@Operation(summary = "Remove all scores of a player", description = "Logged to the audit log.")
	@ApiResponse(responseCode = "200", description = "Number of removed scores")
	@ApiResponse(responseCode = "404", description = "Unknown player")
	@DeleteMapping("/players/{id}/scores")
	public RemovedScores removePlayerScores(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
		return adminService.removePlayerScores(id, identity(jwt));
	}

	private static AdminIdentity identity(Jwt jwt) {
		return new AdminIdentity(Long.parseLong(jwt.getSubject()), jwt.getClaimAsString("username"));
	}

}
