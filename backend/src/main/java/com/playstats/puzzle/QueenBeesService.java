package com.playstats.puzzle;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.playstats.analytics.EventRepository;
import com.playstats.common.ConflictException;
import com.playstats.common.NotFoundException;
import com.playstats.common.PlayStatsMetrics;
import com.playstats.game.Game;
import com.playstats.game.GameRepository;
import com.playstats.puzzle.PuzzleRepository.StoredBoard;
import com.playstats.puzzle.QueenBeesDtos.BoardResponse;
import com.playstats.puzzle.QueenBeesDtos.SolveResponse;
import com.playstats.score.ImplausibleScoreException;
import com.playstats.score.ScoreVerifier;

/**
 * Queen Bees runs on the server: it generates each board, checks and times the solution, and computes the score.
 * The browser only ever sees the flower beds, never the answer, and a run's score can't be typed in.
 * <ul>
 * <li>A run is {@value #BOARDS} boards of growing size, issued one at a time: board n only after board n−1 is
 * solved. Asking for a board again returns the same one with the same clock, so reloading can't reroll an easy
 * board or reset the time.</li>
 * <li>Points per board start at the board's base and drop by {@value #PENALTY_PER_SECOND} per second, down to a
 * quarter of the base. Time runs from when the server issued the board.</li>
 * </ul>
 */
@Service
public class QueenBeesService implements ScoreVerifier {

	public static final String GAME = "queen-bees";
	static final int BOARDS = 3;
	private static final int[] SIZES = { 6, 7, 8 };
	private static final int[] BASE_POINTS = { 1000, 1500, 2000 };
	static final int PENALTY_PER_SECOND = 5;
	/** Faster than any person: only a script submits a board this quickly. */
	static final Duration MIN_SOLVE_TIME = Duration.ofSeconds(3);
	/** The game only submits complete, rule-abiding boards, so wrong answers mean guessing. */
	static final int MAX_WRONG_ATTEMPTS = 10;
	/** Same limit as for scores: a run must be finished within a day. */
	private static final Duration MAX_SESSION_AGE = Duration.ofHours(24);
	/** Boards are only needed until the run is scored. */
	private static final Duration KEEP_BOARDS = Duration.ofDays(2);

	private final PuzzleRepository puzzles;
	private final EventRepository events;
	private final GameRepository games;
	private final PlayStatsMetrics metrics;

	public QueenBeesService(PuzzleRepository puzzles, EventRepository events, GameRepository games,
			PlayStatsMetrics metrics) {
		this.puzzles = puzzles;
		this.events = events;
		this.games = games;
		this.metrics = metrics;
	}

	@Override
	public String game() {
		return GAME;
	}

	/** Issues board {@code board} of the session's run, or returns it again if it was already issued. */
	@Transactional
	public BoardResponse board(UUID sessionId, int board, Long playerId) {
		checkSession(sessionId, playerId);
		StoredBoard stored = puzzles.find(sessionId, board).orElse(null);
		if (stored == null) {
			if (board > 1 && !puzzles.find(sessionId, board - 1).map(StoredBoard::solved).orElse(false)) {
				throw new ConflictException("Solve board " + (board - 1) + " first");
			}
			// The seed never leaves the server; it's stored so a board can be reproduced when debugging
			long seed = ThreadLocalRandom.current().nextLong();
			QueensPuzzle puzzle = QueensGenerator.generate(SIZES[board - 1], seed).puzzle();
			puzzles.insertIfNew(sessionId, board, puzzle, seed, Instant.now());
			stored = puzzles.find(sessionId, board).orElseThrow();
			metrics.puzzle("issued");
		}
		return new BoardResponse(board, BOARDS, stored.size(), stored.puzzle().grid(), stored.solved(),
				stored.points());
	}

	/**
	 * Checks a solution and scores the board. Submitting a solved board again returns the same result.
	 * Wrong answers are counted (no rollback) so they can be capped.
	 */
	@Transactional(noRollbackFor = RejectedSolutionException.class)
	public SolveResponse solve(UUID sessionId, int board, int[] queens, Long playerId) {
		checkSession(sessionId, playerId);
		StoredBoard stored = puzzles.findForUpdate(sessionId, board)
			.orElseThrow(() -> new NotFoundException("Board " + board + " was not issued to this session"));
		if (!stored.solved()) {
			stored = score(stored, queens);
		}
		long timeMs = Duration.between(stored.issuedAt(), stored.solvedAt()).toMillis();
		List<Integer> solved = puzzles.solvedPoints(sessionId);
		return new SolveResponse(board, stored.points(), timeMs, sum(solved), solved.size() == BOARDS);
	}

	private StoredBoard score(StoredBoard stored, int[] queens) {
		if (stored.attempts() >= MAX_WRONG_ATTEMPTS) {
			throw new ConflictException("Too many wrong answers for this board");
		}
		if (!stored.puzzle().isSolvedBy(queens)) {
			puzzles.countWrongAttempt(stored.id());
			metrics.puzzle("wrong");
			throw new RejectedSolutionException("wrong", "That is not a solution");
		}
		Instant now = Instant.now();
		Duration time = Duration.between(stored.issuedAt(), now);
		if (time.compareTo(MIN_SOLVE_TIME) < 0) {
			metrics.puzzle("too_fast");
			throw new RejectedSolutionException("too_fast", "Solved faster than a person can");
		}
		int points = points(stored.board(), time);
		puzzles.markSolved(stored.id(), now, points);
		metrics.puzzle("solved");
		return new StoredBoard(stored.id(), stored.board(), stored.size(), stored.regions(), stored.attempts(),
				stored.issuedAt(), now, points);
	}

	/** The run's score: all boards must be solved. */
	@Override
	@Transactional(readOnly = true)
	public int verifiedScore(UUID sessionId) {
		List<Integer> solved = puzzles.solvedPoints(sessionId);
		if (solved.size() < BOARDS) {
			throw new ImplausibleScoreException("unsolved", "Solve all " + BOARDS + " boards before saving a score");
		}
		return sum(solved);
	}

	/** Deletes boards older than any session that could still be scored. */
	@Transactional
	public int deleteOldBoards(Instant now) {
		return puzzles.deleteIssuedBefore(now.minus(KEEP_BOARDS));
	}

	static int points(int board, Duration time) {
		int base = BASE_POINTS[board - 1];
		return (int) Math.max(base / 4, base - PENALTY_PER_SECOND * time.toSeconds());
	}

	/** The session must have a start event the server recorded, by this player or anonymous, within a day. */
	private void checkSession(UUID sessionId, Long playerId) {
		Game game = games.findBySlug(GAME).orElseThrow(() -> new NotFoundException("Game not found: " + GAME));
		Instant startedAt = events.findSessionStart(sessionId, game.getId(), playerId)
			.orElseThrow(() -> new NotFoundException("No started play session found"));
		if (Duration.between(startedAt, Instant.now()).compareTo(MAX_SESSION_AGE) > 0) {
			throw new ConflictException("Play session has expired");
		}
	}

	private static int sum(List<Integer> points) {
		return points.stream().mapToInt(Integer::intValue).sum();
	}

}
