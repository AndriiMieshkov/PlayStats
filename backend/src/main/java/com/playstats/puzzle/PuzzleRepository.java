package com.playstats.puzzle;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Boards issued to play sessions (table {@code puzzles}). */
@Repository
public class PuzzleRepository {

	/** @param solvedAt null until solved; points likewise */
	public record StoredBoard(long id, int board, int size, String regions, int attempts, Instant issuedAt,
			Instant solvedAt, Integer points) {

		public boolean solved() {
			return solvedAt != null;
		}

		public QueensPuzzle puzzle() {
			return QueensPuzzle.fromLetters(size, regions);
		}

	}

	private static final String COLUMNS = "id, board, size, regions, attempts, issued_at, solved_at, points";

	private static final RowMapper<StoredBoard> STORED_BOARD = PuzzleRepository::mapRow;

	private final JdbcClient jdbc;

	public PuzzleRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public Optional<StoredBoard> find(UUID sessionId, int board) {
		return jdbc.sql("SELECT " + COLUMNS + " FROM puzzles WHERE session_id = :session AND board = :board")
			.param("session", sessionId)
			.param("board", board)
			.query(STORED_BOARD)
			.optional();
	}

	/** Same as {@link #find}, locking the row so two submissions of one board can't both score it. */
	public Optional<StoredBoard> findForUpdate(UUID sessionId, int board) {
		return jdbc.sql("SELECT " + COLUMNS + " FROM puzzles WHERE session_id = :session AND board = :board FOR UPDATE")
			.param("session", sessionId)
			.param("board", board)
			.query(STORED_BOARD)
			.optional();
	}

	/** Stores a new board unless the session already has one with this number (a concurrent request won). */
	public void insertIfNew(UUID sessionId, int board, QueensPuzzle puzzle, long seed, Instant issuedAt) {
		jdbc.sql("""
				INSERT INTO puzzles (session_id, board, size, seed, regions, issued_at)
				VALUES (:session, :board, :size, :seed, :regions, :issuedAt)
				ON CONFLICT ON CONSTRAINT uq_puzzles_session_board DO NOTHING
				""")
			.param("session", sessionId)
			.param("board", board)
			.param("size", puzzle.size())
			.param("seed", seed)
			.param("regions", puzzle.letters())
			.param("issuedAt", Timestamp.from(issuedAt))
			.update();
	}

	public void markSolved(long id, Instant solvedAt, int points) {
		jdbc.sql("UPDATE puzzles SET solved_at = :solvedAt, points = :points WHERE id = :id AND solved_at IS NULL")
			.param("solvedAt", Timestamp.from(solvedAt))
			.param("points", points)
			.param("id", id)
			.update();
	}

	public void countWrongAttempt(long id) {
		jdbc.sql("UPDATE puzzles SET attempts = attempts + 1 WHERE id = :id").param("id", id).update();
	}

	/** Points of every solved board of the session. */
	public List<Integer> solvedPoints(UUID sessionId) {
		return jdbc.sql("SELECT points FROM puzzles WHERE session_id = :session AND solved_at IS NOT NULL")
			.param("session", sessionId)
			.query(Integer.class)
			.list();
	}

	/** @return how many boards were deleted */
	public int deleteIssuedBefore(Instant cutoff) {
		return jdbc.sql("DELETE FROM puzzles WHERE issued_at < :cutoff")
			.param("cutoff", Timestamp.from(cutoff))
			.update();
	}

	private static StoredBoard mapRow(ResultSet rs, int rowNum) throws SQLException {
		Timestamp solvedAt = rs.getTimestamp("solved_at");
		return new StoredBoard(rs.getLong("id"), rs.getInt("board"), rs.getInt("size"), rs.getString("regions"),
				rs.getInt("attempts"), rs.getTimestamp("issued_at").toInstant(),
				solvedAt == null ? null : solvedAt.toInstant(), rs.getObject("points", Integer.class));
	}

}
