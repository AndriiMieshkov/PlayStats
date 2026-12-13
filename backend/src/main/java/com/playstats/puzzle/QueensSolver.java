package com.playstats.puzzle;

import java.util.ArrayList;
import java.util.List;

/**
 * Backtracking solver: places a queen row by row, skipping used columns and regions and the cells next to the
 * previous row's queen. Stops after {@code limit} solutions, so "is it unique?" costs at most two finds.
 */
public final class QueensSolver {

	private QueensSolver() {
	}

	/** Up to {@code limit} solutions, each as the queen's column in every row. */
	public static List<int[]> solve(QueensPuzzle puzzle, int limit) {
		List<int[]> solutions = new ArrayList<>();
		search(puzzle, 0, new int[puzzle.size()], 0, 0, limit, solutions);
		return solutions;
	}

	private static void search(QueensPuzzle puzzle, int row, int[] queens, int usedCols, int usedRegions, int limit,
			List<int[]> solutions) {
		int size = puzzle.size();
		if (row == size) {
			solutions.add(queens.clone());
			return;
		}
		for (int col = 0; col < size && solutions.size() < limit; col++) {
			int region = puzzle.region(row, col);
			if ((usedCols & 1 << col) != 0 || (usedRegions & 1 << region) != 0
					|| row > 0 && Math.abs(col - queens[row - 1]) <= 1) {
				continue;
			}
			queens[row] = col;
			search(puzzle, row + 1, queens, usedCols | 1 << col, usedRegions | 1 << region, limit, solutions);
		}
	}

}
