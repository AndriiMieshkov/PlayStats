package com.playstats.puzzle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.SplittableRandom;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.playstats.puzzle.QueensGenerator.Generated;

class QueensGeneratorTest {

	private static final int SEEDS = 150;

	@ParameterizedTest
	@ValueSource(ints = { 6, 7, 8 })
	void everyBoardHasExactlyThePlantedSolution(int size) {
		for (long seed = 0; seed < SEEDS; seed++) {
			Generated generated = QueensGenerator.generate(size, seed);
			List<int[]> solutions = QueensSolver.solve(generated.puzzle(), 2);

			assertThat(solutions).as("seed %d", seed).hasSize(1);
			assertThat(solutions.get(0)).isEqualTo(generated.solution());
			assertThat(generated.puzzle().isSolvedBy(generated.solution())).isTrue();
		}
	}

	@ParameterizedTest
	@ValueSource(ints = { 6, 7, 8 })
	void everyRegionIsConnectedAndHoldsOneQueen(int size) {
		for (long seed = 0; seed < SEEDS; seed++) {
			Generated generated = QueensGenerator.generate(size, seed);
			QueensPuzzle puzzle = generated.puzzle();
			for (int region = 0; region < size; region++) {
				assertThat(isConnected(puzzle, region)).as("seed %d region %d", seed, region).isTrue();
			}
			Set<Integer> queenRegions = new HashSet<>();
			for (int row = 0; row < size; row++) {
				queenRegions.add(puzzle.region(row, generated.solution()[row]));
			}
			assertThat(queenRegions).hasSize(size);
			assertThat(QueensGenerator.singleCellRegions(size, puzzle.regions())).isLessThanOrEqualTo(1);
		}
	}

	@Test
	void sameSeedGivesTheSameBoard() {
		assertThat(QueensGenerator.generate(8, 42).puzzle().letters())
			.isEqualTo(QueensGenerator.generate(8, 42).puzzle().letters());
		assertThat(QueensGenerator.generate(8, 42).puzzle().letters())
			.isNotEqualTo(QueensGenerator.generate(8, 43).puzzle().letters());
	}

	@Test
	void boardsVary() {
		Set<String> boards = new HashSet<>();
		for (long seed = 0; seed < 50; seed++) {
			boards.add(QueensGenerator.generate(7, seed).puzzle().letters());
		}
		assertThat(boards).hasSize(50);
	}

	@Test
	void placedQueensNeverTouch() {
		SplittableRandom rng = new SplittableRandom(7);
		for (int i = 0; i < 200; i++) {
			int[] queens = QueensGenerator.placeQueens(8, rng);
			assertThat(Arrays.stream(queens).distinct().count()).isEqualTo(8);
			for (int row = 1; row < 8; row++) {
				assertThat(Math.abs(queens[row] - queens[row - 1])).isGreaterThan(1);
			}
		}
	}

	@Test
	void noPlacementExistsForTinyBoards() {
		assertThatThrownBy(() -> QueensGenerator.placeQueens(3, new SplittableRandom(1)))
			.isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void generatingABoardIsFast() {
		long start = System.nanoTime();
		for (long seed = 1000; seed < 1100; seed++) {
			QueensGenerator.generate(8, seed);
		}
		Duration perBoard = Duration.ofNanos(System.nanoTime() - start).dividedBy(100);
		// Generous budget so slow CI machines pass; typically a few milliseconds
		assertThat(perBoard).isLessThan(Duration.ofMillis(100));
	}

	@Test
	void connectivityCheckDetectsASplitRegion() {
		// Region 0 is a line A A A; removing the middle cell splits it
		int[] regions = { 0, 0, 0, 1, 1, 1, 1, 1, 1 };
		assertThat(QueensGenerator.staysConnectedWithout(3, regions, 1)).isFalse();
		assertThat(QueensGenerator.staysConnectedWithout(3, regions, 0)).isTrue();
		// A one-cell region would vanish
		assertThat(QueensGenerator.staysConnectedWithout(3, new int[] { 0, 1, 1, 1, 1, 1, 1, 1, 1 }, 0)).isFalse();
	}

	private static boolean isConnected(QueensPuzzle puzzle, int region) {
		int size = puzzle.size();
		int[] regions = puzzle.regions();
		int start = -1;
		int cells = 0;
		for (int cell = 0; cell < regions.length; cell++) {
			if (regions[cell] == region) {
				cells++;
				start = cell;
			}
		}
		if (start < 0) {
			return false;
		}
		Set<Integer> seen = new HashSet<>(List.of(start));
		List<Integer> queue = new ArrayList<>(List.of(start));
		for (int head = 0; head < queue.size(); head++) {
			for (int next : QueensGenerator.neighbours(size, queue.get(head))) {
				if (regions[next] == region && seen.add(next)) {
					queue.add(next);
				}
			}
		}
		return seen.size() == cells;
	}

}
