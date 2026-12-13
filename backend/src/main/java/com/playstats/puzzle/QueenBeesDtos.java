package com.playstats.puzzle;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import io.swagger.v3.oas.annotations.media.Schema;

public final class QueenBeesDtos {

	private QueenBeesDtos() {
	}

	/** A board to solve. The solution is never sent. */
	public record BoardResponse(
			@Schema(description = "Board number in the run, 1–3", example = "1") int board,
			@Schema(description = "Boards in a run", example = "3") int boards,
			@Schema(description = "Grid size N (N×N)", example = "6") int size,
			@Schema(description = "Flower bed (0…N−1) of every cell, as rows") int[][] regions,
			boolean solved,
			@Schema(description = "Points for this board once solved", nullable = true) Integer points) {
	}

	public record SolutionRequest(
			@Schema(description = "Column (0-based) of the queen in each row, top to bottom", example = "[1, 3, 5, 0, 2, 4]")
			@NotNull @Size(min = 4, max = 12) int[] queens) {
	}

	public record SolveResponse(
			int board,
			@Schema(description = "Points for this board: fewer the longer it took") int points,
			@Schema(description = "Solve time measured by the server, from when the board was issued") long timeMs,
			@Schema(description = "Points of all boards solved so far; the run's score once complete") int totalPoints,
			@Schema(description = "All boards solved: submit totalPoints as the score") boolean runComplete) {
	}

}
