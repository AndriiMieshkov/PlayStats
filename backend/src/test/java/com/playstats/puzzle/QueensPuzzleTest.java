package com.playstats.puzzle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

/** Rules and the solver on hand-made boards. */
class QueensPuzzleTest {

	/**
	 * A 4×4 board whose only solution is columns 1, 3, 0, 2. The other non-touching 4×4 placement (2, 0, 3, 1)
	 * puts two queens in region A.
	 * <pre>
	 * A A A B
	 * A B B B
	 * C C D D
	 * C C D D
	 * </pre>
	 */
	private static final QueensPuzzle UNIQUE = QueensPuzzle.fromLetters(4, "AAABABBBCCDDCCDD");

	@Test
	void solverFindsTheOnlySolution() {
		assertThat(QueensSolver.solve(UNIQUE, 2)).containsExactly(new int[] { 1, 3, 0, 2 });
	}

	@Test
	void solverCountsSeveralSolutions() {
		// Four row stripes: both 4×4 placements (1,3,0,2) and (2,0,3,1) fit
		QueensPuzzle rows = QueensPuzzle.fromLetters(4, "AAAABBBBCCCCDDDD");
		assertThat(QueensSolver.solve(rows, 10)).hasSize(2);
		assertThat(QueensSolver.solve(rows, 1)).hasSize(1);
	}

	@Test
	void solverReportsUnsolvableBoards() {
		// Region A covers two whole rows, which need two queens
		QueensPuzzle impossible = QueensPuzzle.fromLetters(4, "AAAAAAAABBCCDDDD");
		assertThat(QueensSolver.solve(impossible, 2)).isEmpty();
	}

	@Test
	void checksEveryRule() {
		assertThat(UNIQUE.isSolvedBy(new int[] { 1, 3, 0, 2 })).isTrue();
		assertThat(UNIQUE.isSolvedBy(new int[] { 2, 0, 3, 1 })).as("two queens in region A").isFalse();
		assertThat(UNIQUE.isSolvedBy(new int[] { 0, 2, 0, 2 })).as("same column").isFalse();
		assertThat(UNIQUE.isSolvedBy(new int[] { 1, 0, 3, 2 })).as("touching diagonally").isFalse();
		assertThat(UNIQUE.isSolvedBy(new int[] { 1, 3, 0 })).as("missing row").isFalse();
		assertThat(UNIQUE.isSolvedBy(new int[] { 1, 3, 0, 4 })).as("off the board").isFalse();
		assertThat(UNIQUE.isSolvedBy(new int[] { 1, 3, 0, -1 })).as("off the board").isFalse();
		assertThat(UNIQUE.isSolvedBy(null)).isFalse();
	}

	@Test
	void lettersRoundTrip() {
		assertThat(QueensPuzzle.fromLetters(4, UNIQUE.letters()).letters()).isEqualTo("AAABABBBCCDDCCDD");
		assertThat(UNIQUE.grid()[1]).containsExactly(0, 1, 1, 1);
	}

	@Test
	void rejectsMalformedBoards() {
		assertThatThrownBy(() -> new QueensPuzzle(4, new int[15])).isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> QueensPuzzle.fromLetters(4, "AAABABBBCCDDCCDE"))
			.isInstanceOf(IllegalArgumentException.class);
	}

}
