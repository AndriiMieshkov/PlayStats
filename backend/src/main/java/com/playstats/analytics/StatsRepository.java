package com.playstats.analytics;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.playstats.analytics.AnalyticsDtos.DailyPlays;

/** Aggregates over the events table. A session counts if it has a 'start' event inside the window. */
@Repository
public class StatsRepository {

	public record SessionTotals(long started, long finished, Double avgSessionMs, long uniquePlayers) {
	}

	/** @param maxStep highest progress step the session reached (0 if none) */
	public record StepCount(int maxStep, long sessions) {
	}

	private static final String SESSIONS_CTE = """
			WITH sessions AS (
			    SELECT session_id,
			           min(created_at) FILTER (WHERE type = 'start')  AS started_at,
			           min(created_at) FILTER (WHERE type = 'finish') AS finished_at,
			           max(step)       FILTER (WHERE type = 'progress') AS max_step,
			           max(player_id) AS player_id
			    FROM events
			    WHERE game_id = :gameId AND created_at >= :since
			    GROUP BY session_id
			)
			""";

	private static final String TOTALS_SQL = SESSIONS_CTE + """
			SELECT count(*)                                  AS started,
			       count(finished_at)                        AS finished,
			       CAST(avg(EXTRACT(EPOCH FROM finished_at - started_at) * 1000)
			           FILTER (WHERE finished_at >= started_at) AS DOUBLE PRECISION) AS avg_session_ms,
			       count(DISTINCT player_id)                 AS unique_players
			FROM sessions
			WHERE started_at IS NOT NULL
			""";

	private static final String STEPS_SQL = SESSIONS_CTE + """
			SELECT coalesce(max_step, 0) AS max_step, count(*) AS sessions
			FROM sessions
			WHERE started_at IS NOT NULL
			GROUP BY 1
			ORDER BY 1
			""";

	// One row per UTC day in [from, to], including days with no events
	private static final String DAILY_SQL = """
			SELECT d::date AS day,
			       count(e.id) FILTER (WHERE e.type = 'start')  AS starts,
			       count(e.id) FILTER (WHERE e.type = 'finish') AS finishes
			FROM generate_series(CAST(:from AS date), CAST(:to AS date), interval '1 day') AS d
			LEFT JOIN events e
			       ON e.game_id = :gameId
			      AND e.created_at >= :since
			      AND (e.created_at AT TIME ZONE 'UTC')::date = d::date
			GROUP BY d
			ORDER BY d
			""";

	private final JdbcClient jdbcClient;

	public StatsRepository(JdbcClient jdbcClient) {
		this.jdbcClient = jdbcClient;
	}

	public SessionTotals totals(long gameId, Instant since) {
		return jdbcClient.sql(TOTALS_SQL)
			.param("gameId", gameId)
			.param("since", Timestamp.from(since))
			.query((rs, rowNum) -> new SessionTotals(rs.getLong("started"), rs.getLong("finished"),
					rs.getObject("avg_session_ms", Double.class), rs.getLong("unique_players")))
			.single();
	}

	public List<StepCount> sessionsByMaxStep(long gameId, Instant since) {
		return jdbcClient.sql(STEPS_SQL)
			.param("gameId", gameId)
			.param("since", Timestamp.from(since))
			.query((rs, rowNum) -> new StepCount(rs.getInt("max_step"), rs.getLong("sessions")))
			.list();
	}

	public List<DailyPlays> playsPerDay(long gameId, Instant since, LocalDate from, LocalDate to) {
		return jdbcClient.sql(DAILY_SQL)
			.param("gameId", gameId)
			.param("since", Timestamp.from(since))
			.param("from", from)
			.param("to", to)
			.query((rs, rowNum) -> new DailyPlays(rs.getObject("day", LocalDate.class), rs.getLong("starts"),
					rs.getLong("finishes")))
			.list();
	}

}
