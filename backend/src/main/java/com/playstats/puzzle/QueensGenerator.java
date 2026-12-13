package com.playstats.puzzle;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.SplittableRandom;

/**
 * Generates queens puzzles with exactly one solution. The same seed always gives the same puzzle.
 * <ol>
 * <li><b>Solution first</b>: randomised backtracking places one queen per row and column, none touching.</li>
 * <li><b>Regions grow from the queens</b>: each queen seeds a region, then a randomised flood fill hands every free
 * cell to a neighbouring region. Every region is connected and holds exactly one queen, so the planted placement
 * is a solution.</li>
 * <li><b>Repair until unique</b>: the solver looks for a second solution. If there is one, a cell where its queen
 * differs from the planted one moves to a neighbouring region (keeping both regions connected). The planted
 * solution stays valid, while the other one now has two queens in a region. Repeat; if repairs run out, start
 * over with a new placement.</li>
 * <li><b>No giveaways</b>: a one-cell region is a free queen, so boards with more than one are thrown away.</li>
 * </ol>
 */
public final class QueensGenerator {

	/** Repairs per attempt before starting over; most boards need well under 20. */
	static final int MAX_REPAIRS = 60;

	private static final int[][] STEPS = { { -1, 0 }, { 1, 0 }, { 0, -1 }, { 0, 1 } };

	private QueensGenerator() {
	}

	/** @param solution the planted (and only) solution: the queen's column in each row */
	public record Generated(QueensPuzzle puzzle, int[] solution) {
	}

	public static Generated generate(int size, long seed) {
		SplittableRandom rng = new SplittableRandom(seed);
		while (true) {
			int[] queens = placeQueens(size, rng);
			int[] regions = growRegions(size, queens, rng);
			if (repairUntilUnique(size, regions, queens, rng) && singleCellRegions(size, regions) <= 1) {
				return new Generated(new QueensPuzzle(size, regions), queens);
			}
		}
	}

	// ---------- 1. a random valid placement ----------

	static int[] placeQueens(int size, SplittableRandom rng) {
		int[] queens = new int[size];
		if (!place(0, queens, new boolean[size], rng)) {
			throw new IllegalArgumentException("No placement for size " + size);
		}
		return queens;
	}

	private static boolean place(int row, int[] queens, boolean[] usedCols, SplittableRandom rng) {
		if (row == queens.length) {
			return true;
		}
		for (int col : shuffledColumns(queens.length, rng)) {
			if (usedCols[col] || row > 0 && Math.abs(col - queens[row - 1]) <= 1) {
				continue;
			}
			queens[row] = col;
			usedCols[col] = true;
			if (place(row + 1, queens, usedCols, rng)) {
				return true;
			}
			usedCols[col] = false;
		}
		return false;
	}

	private static int[] shuffledColumns(int size, SplittableRandom rng) {
		int[] cols = new int[size];
		for (int i = 0; i < size; i++) {
			cols[i] = i;
		}
		for (int i = size - 1; i > 0; i--) {
			int j = rng.nextInt(i + 1);
			int swap = cols[i];
			cols[i] = cols[j];
			cols[j] = swap;
		}
		return cols;
	}

	// ---------- 2. regions grown from the queens ----------

	static int[] growRegions(int size, int[] queens, SplittableRandom rng) {
		int[] regions = new int[size * size];
		Arrays.fill(regions, -1);
		// Frontier entries are {cell, region}: a free cell that the region could claim next
		List<int[]> frontier = new ArrayList<>();
		for (int row = 0; row < size; row++) {
			int cell = row * size + queens[row];
			regions[cell] = row;
			addNeighbours(size, cell, row, regions, frontier);
		}
		while (!frontier.isEmpty()) {
			// Swap-remove a random entry, so growth is random but every region keeps a chance to grow
			int i = rng.nextInt(frontier.size());
			int[] entry = frontier.get(i);
			frontier.set(i, frontier.get(frontier.size() - 1));
			frontier.remove(frontier.size() - 1);
			if (regions[entry[0]] == -1) {
				regions[entry[0]] = entry[1];
				addNeighbours(size, entry[0], entry[1], regions, frontier);
			}
		}
		return regions;
	}

	private static void addNeighbours(int size, int cell, int region, int[] regions, List<int[]> frontier) {
		for (int neighbour : neighbours(size, cell)) {
			if (regions[neighbour] == -1) {
				frontier.add(new int[] { neighbour, region });
			}
		}
	}

	// ---------- 3. repair until the planted solution is the only one ----------

	private static boolean repairUntilUnique(int size, int[] regions, int[] queens, SplittableRandom rng) {
		for (int repair = 0; repair <= MAX_REPAIRS; repair++) {
			List<int[]> solutions = QueensSolver.solve(new QueensPuzzle(size, regions), 2);
			if (solutions.size() == 1) {
				return true;
			}
			int[] other = Arrays.equals(solutions.get(0), queens) ? solutions.get(1) : solutions.get(0);
			List<int[]> moves = repairMoves(size, regions, queens, other);
			if (moves.isEmpty()) {
				return false;
			}
			int[] move = moves.get(rng.nextInt(moves.size()));
			regions[move[0]] = move[1];
		}
		return false;
	}

	/**
	 * Moves {cell, new region} that break the other solution: hand one of its queen cells (never a planted queen)
	 * to a neighbouring region, if the region it leaves stays connected.
	 */
	private static List<int[]> repairMoves(int size, int[] regions, int[] queens, int[] other) {
		List<int[]> moves = new ArrayList<>();
		for (int row = 0; row < size; row++) {
			if (other[row] == queens[row]) {
				continue;
			}
			int cell = row * size + other[row];
			if (!staysConnectedWithout(size, regions, cell)) {
				continue;
			}
			for (int neighbour : neighbours(size, cell)) {
				int target = regions[neighbour];
				if (target != regions[cell] && moves.stream().noneMatch(m -> m[0] == cell && m[1] == target)) {
					moves.add(new int[] { cell, target });
				}
			}
		}
		return moves;
	}

	/** Whether the cell's region is still connected after the cell leaves it. */
	static boolean staysConnectedWithout(int size, int[] regions, int removed) {
		int region = regions[removed];
		int start = -1;
		int cells = 0;
		for (int cell = 0; cell < regions.length; cell++) {
			if (cell != removed && regions[cell] == region) {
				cells++;
				start = cell;
			}
		}
		if (cells == 0) {
			return false; // the region would vanish
		}
		boolean[] seen = new boolean[regions.length];
		seen[start] = true;
		int reached = 1;
		List<Integer> queue = new ArrayList<>(List.of(start));
		for (int head = 0; head < queue.size(); head++) {
			for (int neighbour : neighbours(size, queue.get(head))) {
				if (neighbour != removed && !seen[neighbour] && regions[neighbour] == region) {
					seen[neighbour] = true;
					reached++;
					queue.add(neighbour);
				}
			}
		}
		return reached == cells;
	}

	static int singleCellRegions(int size, int[] regions) {
		int[] cells = new int[size];
		for (int region : regions) {
			cells[region]++;
		}
		return (int) Arrays.stream(cells).filter(count -> count == 1).count();
	}

	static List<Integer> neighbours(int size, int cell) {
		int row = cell / size;
		int col = cell % size;
		List<Integer> result = new ArrayList<>(4);
		for (int[] step : STEPS) {
			int r = row + step[0];
			int c = col + step[1];
			if (r >= 0 && r < size && c >= 0 && c < size) {
				result.add(r * size + c);
			}
		}
		return result;
	}

}
