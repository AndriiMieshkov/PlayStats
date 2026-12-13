package com.playstats.puzzle;

/**
 * A queens puzzle (one-star Star Battle): an N×N grid split into N connected regions ("flower beds"). A solution
 * places one queen per row, column and region, and no two queens touch, not even diagonally.
 *
 * @param regions region index (0…size−1) of every cell, row by row
 */
public record QueensPuzzle(int size, int[] regions) {

	public QueensPuzzle {
		if (size < 4 || size > 12 || regions.length != size * size) {
			throw new IllegalArgumentException("Invalid puzzle size");
		}
		for (int region : regions) {
			if (region < 0 || region >= size) {
				throw new IllegalArgumentException("Region out of range: " + region);
			}
		}
	}

	public int region(int row, int col) {
		return regions[row * size + col];
	}

	/** Regions as rows of indexes, for the API. */
	public int[][] grid() {
		int[][] grid = new int[size][size];
		for (int row = 0; row < size; row++) {
			System.arraycopy(regions, row * size, grid[row], 0, size);
		}
		return grid;
	}

	/** Compact storage form: one letter per cell (A = region 0), row by row. */
	public String letters() {
		StringBuilder letters = new StringBuilder(regions.length);
		for (int region : regions) {
			letters.append((char) ('A' + region));
		}
		return letters.toString();
	}

	public static QueensPuzzle fromLetters(int size, String letters) {
		int[] regions = new int[letters.length()];
		for (int i = 0; i < regions.length; i++) {
			regions[i] = letters.charAt(i) - 'A';
		}
		return new QueensPuzzle(size, regions);
	}

	/**
	 * Whether {@code queens} (the queen's column in each row) solves the puzzle. Checks the rules rather than
	 * comparing with a stored answer; generated puzzles have exactly one solution anyway.
	 */
	public boolean isSolvedBy(int[] queens) {
		if (queens == null || queens.length != size) {
			return false;
		}
		boolean[] usedCols = new boolean[size];
		boolean[] usedRegions = new boolean[size];
		for (int row = 0; row < size; row++) {
			int col = queens[row];
			if (col < 0 || col >= size || usedCols[col] || usedRegions[region(row, col)]) {
				return false;
			}
			// Rows and columns are already distinct, so touching queens can only be diagonal neighbours
			if (row > 0 && Math.abs(col - queens[row - 1]) == 1) {
				return false;
			}
			usedCols[col] = true;
			usedRegions[region(row, col)] = true;
		}
		return true;
	}

}
