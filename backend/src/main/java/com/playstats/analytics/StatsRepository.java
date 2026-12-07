package com.playstats.analytics;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.playstats.analytics.AnalyticsDtos.DailyPlays;

/**
 * Stats for a game over a window of UTC days, combining two sources:
 * <ul>
 * <li>raw {@code events} (recent sessions, within the retention window), aggregated on the fly</li>
 * <li>{@code daily_game_stats} / {@code daily_funnel_stats} (older sessions, rolled up by {@link EventRetentionService})</li>
 * </ul>
 * A session is in exactly one of the two, and every metric is a count or sum, so adding them is exact whether or
 * not the cleanup has run. A raw session counts if its start event is inside the window.
 */
@Repository
public class StatsRepository {

	/**
	 * Additive session metrics. {@code uniquePlayers} is only meaningful for raw data (distinct counts don't add up).
	 * @param timedSessions finished sessions with a measurable duration
	 * @param timedDurationMs sum of those durations
	 */
	public record SessionSums(long sessions, long finished, long timedSessions, double timedDurationMs,
			long uniquePlayers) {

		public SessionSums plus(SessionSums other) {
			return new SessionSums(sessions + other.sessions, finished + other.finished,
					timedSessions + other.timedSessions, timedDurationMs + other.timedDurationMs, 0);
		}

	}

	/** @param maxStep highest progress step the sessions reached (0 if none) */
	public record StepCount(int maxStep, long sessions) {
	}

	private static final String RAW_SESSIONS_CTE = """
			WITH sessions AS (
			    SELECT session_id,
			           min(created_at) FILTER (WHERE type = 'start')    AS started_at,
			           min(created_at) FILTER (WHERE type = 'finish')   AS finished_at,
			           max(step)       FILTER (WHERE type = 'progress') AS max_step,
			           max(player_id) AS player_id
			    FROM events
			    WHERE game_id = :gameId AND created_at >= :since
			    GROUP BY session_id
			)
			""";

	private static final String RAW_TOTALS_SQL = RAW_SESSIONS_CTE + """
			SELECT count(*)                                         AS sessions,
			       count(finished_at)                               AS finished,
			       count(*) FILTER (WHERE finished_at >= started_at) AS timed_sessions,
			       CAST(coalesce(sum(EXTRACT(EPOCH FROM finished_at - started_at) * 1000)
			           FILTER (WHERE finished_at >= started_at), 0) AS DOUBLE PRECISION) AS timed_duration_ms,
			       count(DISTINCT player_id)                        AS unique_players
			FROM sessions
			WHERE started_at IS NOT NULL
			""";

	private static final String ROLLUP_TOTALS_SQL = """
			SELECT coalesce(sum(sessions), 0)          AS sessions,
			       coalesce(sum(finished_sessions), 0) AS finished,
			       coalesce(sum(timed_sessions), 0)    AS timed_sessions,
			       CAST(coalesce(sum(timed_duration_ms), 0) AS DOUBLE PRECISION) AS timed_duration_ms
			FROM daily_game_stats
			WHERE game_id = :gameId AND day >= :from
			""";

	/** Funnel counts from both sources, merged by step. */
	private static final String STEPS_SQL = RAW_SESSIONS_CTE + """
			, combined AS (
			    SELECT coalesce(max_step, 0) AS max_step, count(*) AS sessions
			    FROM sessions
			    WHERE started_at IS NOT NULL
			    GROUP BY 1
			    UNION ALL
			    SELECT max_step, sum(sessions)
			    FROM daily_funnel_stats
			    WHERE game_id = :gameId AND day >= :from
			    GROUP BY 1
			)
			SELECT max_step, sum(sessions) AS sessions FROM combined GROUP BY max_step ORDER BY max_step
			""";

	/** One row per UTC day in [from, to] (days without data are 0): raw event counts + rolled-up counts. */
	private static final String DAILY_SQL = """
			WITH raw AS (
			    SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
			           count(*) FILTER (WHERE type = 'start')  AS starts,
			           count(*) FILTER (WHERE type = 'finish') AS finishes
			    FROM events
			    WHERE game_id = :gameId AND created_at >= :since
			    GROUP BY 1
			)
			SELECT d::date AS day,
			       coalesce(raw.starts, 0) + coalesce(r.start_events, 0)    AS starts,
			       coalesce(raw.finishes, 0) + coalesce(r.finish_events, 0) AS finishes
			FROM generate_series(CAST(:from AS date), CAST(:to AS date), interval '1 day') AS d
			LEFT JOIN raw ON raw.day = d::date
			LEFT JOIN daily_game_stats r ON r.game_id = :gameId AND r.day = d::date
			ORDER BY d
			""";

	private final JdbcClient jdbcClient;

	public StatsRepository(JdbcClient jdbcClient) {
		this.jdbcClient = jdbcClient;
	}

	public SessionSums rawTotals(long gameId, Instant since) {
		return jdbcClient.sql(RAW_TOTALS_SQL)
			.param("gameId", gameId)
			.param("since", Timestamp.from(since))
			.query((rs, rowNum) -> new SessionSums(rs.getLong("sessions"), rs.getLong("finished"),
					rs.getLong("timed_sessions"), rs.getDouble("timed_duration_ms"), rs.getLong("unique_players")))
			.single();
	}

	public SessionSums rolledUpTotals(long gameId, LocalDate from) {
		return jdbcClient.sql(ROLLUP_TOTALS_SQL)
			.param("gameId", gameId)
			.param("from", from)
			.query((rs, rowNum) -> new SessionSums(rs.getLong("sessions"), rs.getLong("finished"),
					rs.getLong("timed_sessions"), rs.getDouble("timed_duration_ms"), 0))
			.single();
	}

	public List<StepCount> sessionsByMaxStep(long gameId, Instant since, LocalDate from) {
		return jdbcClient.sql(STEPS_SQL)
			.param("gameId", gameId)
			.param("since", Timestamp.from(since))
			.param("from", from)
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
