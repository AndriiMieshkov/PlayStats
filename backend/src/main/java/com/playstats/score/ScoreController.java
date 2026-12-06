package com.playstats.score;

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

@RestController
public class ScoreController {

	private final ScoreService scoreService;

	public ScoreController(ScoreService scoreService) {
		this.scoreService = scoreService;
	}

	@PostMapping("/api/games/{slug}/scores")
	@ResponseStatus(HttpStatus.CREATED)
	public ScoreResponse submit(@PathVariable String slug, @Valid @RequestBody SubmitScoreRequest request,
			@AuthenticationPrincipal Jwt jwt) {
		return scoreService.submit(Long.valueOf(jwt.getSubject()), slug, request);
	}

	@GetMapping("/api/players/me/scores")
	public MyScoresResponse myScores(@AuthenticationPrincipal Jwt jwt) {
		return scoreService.myScores(Long.valueOf(jwt.getSubject()));
	}

}
