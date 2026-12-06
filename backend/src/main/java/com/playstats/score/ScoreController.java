package com.playstats.score;

import static com.playstats.config.OpenApiConfig.BEARER_AUTH;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.playstats.score.ScoreDtos.MyScoresResponse;
import com.playstats.score.ScoreDtos.ScoreResponse;
import com.playstats.score.ScoreDtos.SubmitScoreRequest;

import jakarta.validation.Valid;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Scores")
public class ScoreController {

	private final ScoreService scoreService;

	public ScoreController(ScoreService scoreService) {
		this.scoreService = scoreService;
	}

	@Operation(summary = "Submit a score", security = @SecurityRequirement(name = BEARER_AUTH),
			description = "Send the sessionId whose start event the game recorded. The server measures the session "
					+ "length itself and checks the score against the game's max score, minimum session length and "
					+ "max points per second. One score per session; limited submissions per minute.")
	@ApiResponse(responseCode = "201", description = "Score saved; personalBest tells if it beat the player's previous best")
	@ApiResponse(responseCode = "400", description = "Invalid request body")
	@ApiResponse(responseCode = "401", description = "Missing or invalid token")
	@ApiResponse(responseCode = "404", description = "Unknown game")
	@ApiResponse(responseCode = "409", description = "This session already has a score")
	@ApiResponse(responseCode = "422", description = "Unknown session, or the score failed a plausibility check")
	@ApiResponse(responseCode = "429", description = "Too many submissions; see Retry-After")
	@PostMapping("/api/games/{slug}/scores")
	@ResponseStatus(HttpStatus.CREATED)
	public ScoreResponse submit(@PathVariable String slug, @Valid @RequestBody SubmitScoreRequest request,
			@AuthenticationPrincipal Jwt jwt) {
		return scoreService.submit(Long.valueOf(jwt.getSubject()), slug, request);
	}

	@Operation(summary = "Current player's scores", description = "Best score per game and the 20 most recent scores.",
			security = @SecurityRequirement(name = BEARER_AUTH))
	@GetMapping("/api/players/me/scores")
	public MyScoresResponse myScores(@AuthenticationPrincipal Jwt jwt) {
		return scoreService.myScores(Long.valueOf(jwt.getSubject()));
	}

}
