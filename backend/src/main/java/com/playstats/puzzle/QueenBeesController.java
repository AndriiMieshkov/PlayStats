package com.playstats.puzzle;

import java.util.UUID;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.playstats.puzzle.QueenBeesDtos.BoardResponse;
import com.playstats.puzzle.QueenBeesDtos.SolutionRequest;
import com.playstats.puzzle.QueenBeesDtos.SolveResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Queen Bees", description = "Server-generated puzzle boards: the server checks, times and scores them")
@RequestMapping("/api/games/queen-bees/sessions/{sessionId}/boards/{board}")
public class QueenBeesController {

	private final QueenBeesService service;

	public QueenBeesController(QueenBeesService service) {
		this.service = service;
	}

	@Operation(summary = "Get a board of the run",
			description = "Works without a token, like events. The session needs a recorded start event. Board n is "
					+ "issued once board n−1 is solved; asking again returns the same board (its clock keeps running).")
	@ApiResponse(responseCode = "200", description = "The board's flower beds (never the solution)")
	@ApiResponse(responseCode = "400", description = "Board number outside 1–3 or malformed session id")
	@ApiResponse(responseCode = "404", description = "No started play session found")
	@ApiResponse(responseCode = "409", description = "Previous board not solved yet, or the session expired")
	@PostMapping
	public BoardResponse board(@PathVariable UUID sessionId,
			@Parameter(description = "Board number, 1–3") @PathVariable @Min(1) @Max(QueenBeesService.BOARDS) int board,
			@AuthenticationPrincipal Jwt jwt) {
		return service.board(sessionId, board, playerId(jwt));
	}

	@Operation(summary = "Submit a board's solution",
			description = "The server checks the rules and measures the time since the board was issued. Once all "
					+ "boards are solved, submit totalPoints as the score: the server only accepts that exact score.")
	@ApiResponse(responseCode = "200", description = "Solved: points for the board and the run so far")
	@ApiResponse(responseCode = "400", description = "Invalid body")
	@ApiResponse(responseCode = "404", description = "No started session, or the board wasn't issued")
	@ApiResponse(responseCode = "409", description = "Too many wrong answers for this board, or the session expired")
	@ApiResponse(responseCode = "422", description = "Not a solution, or solved faster than a person can")
	@PostMapping("/solution")
	public SolveResponse solve(@PathVariable UUID sessionId,
			@PathVariable @Min(1) @Max(QueenBeesService.BOARDS) int board,
			@Valid @RequestBody SolutionRequest request, @AuthenticationPrincipal Jwt jwt) {
		return service.solve(sessionId, board, request.queens(), playerId(jwt));
	}

	private static Long playerId(Jwt jwt) {
		return jwt == null ? null : Long.valueOf(jwt.getSubject());
	}

}
