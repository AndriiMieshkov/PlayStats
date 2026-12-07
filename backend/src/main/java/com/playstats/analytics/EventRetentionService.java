package com.playstats.analytics;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Keeps the events table bounded: sessions that started before the retention window are summarised into
 * {@code daily_game_stats} / {@code daily_funnel_stats} and their raw events deleted.
 * <p>
 * Design notes:
 * <ul>
 * <li><b>Whole sessions</b> move at once, keyed by the session's first event, so no session is ever split between
 * raw and rolled-up data. Every rollup column is a count or sum, so stats stay exact before, during and after a
 * run (see {@link StatsRepository}).</li>
 * <li><b>Batches</b> of {@value #BATCH_SESSIONS} sessions, each in its own transaction: summarise and delete are
 * atomic per batch, and a crash leaves no half-processed batch.</li>
 * <li><b>Advisory lock</b>: if several app instances run the job at once, only one processes a batch, so nothing
 * is counted twice.</li>
 * </ul>
 */
@Service
public class EventRetentionService {

	private static final Log log = LogFactory.getLog(EventRetentionService.class);

	static final int BATCH_SESSIONS = 5_000;

	/** Arbitrary constant identifying this job's Postgres advisory lock. */
	private static final long LOCK_KEY = 0x504C_4159_524F_4C4CL; // "PLAYROLL"

	/**
	 * Sessions with any event before the cutoff, i.e. whose first event is before it. Filtering on created_at lets
	 * Postgres 18 skip-scan the (game_id, created_at) index instead of grouping the whole table.
	 */
	private static final String SELECT_BATCH = """
			CREATE TEMP TABLE expired_sessions ON COMMIT DROP AS
			SELECT DISTINCT session_id
			FROM events
			WHERE created_at < :cutoff
			LIMIT :limit
			""";

	/** Per-session summary of the batch, shared by the statements below. */
	private static final String SUMMARISE_SESSIONS = """
			CREATE TEMP TABLE expired_summary ON COMMIT DROP AS
			SELECT e.game_id,
			       e.session_id,
			       min(e.created_at) FILTER (WHERE e.type = 'start')    AS started_at,
			       min(e.created_at) FILTER (WHERE e.type = 'finish')   AS finished_at,
			       max(e.step)       FILTER (WHERE e.type = 'progress') AS max_step
			FROM events e
			JOIN expired_sessions x USING (session_id)
			GROUP BY e.game_id, e.session_id
			""";

	/** Plays per day: start/finish events counted on the day they happened. */
	private static final String ROLL_UP_EVENT_COUNTS = """
			INSERT INTO daily_game_stats (game_id, day, start_events, finish_events)
			SELECT e.game_id,
			       (e.created_at AT TIME ZONE 'UTC')::date,
			       count(*) FILTER (WHERE e.type = 'start'),
			       count(*) FILTER (WHERE e.type = 'finish')
			FROM events e
			JOIN expired_sessions x USING (session_id)
			GROUP BY 1, 2
			ON CONFLICT (game_id, day) DO UPDATE SET
			    start_events  = daily_game_stats.start_events  + EXCLUDED.start_events,
			    finish_events = daily_game_stats.finish_events + EXCLUDED.finish_events
			""";

	/** Session metrics on the day the session started (same rules as the raw stats query). */
	private static final String ROLL_UP_SESSIONS = """
			INSERT INTO daily_game_stats (game_id, day, sessions, finished_sessions, timed_sessions, timed_duration_ms)
			SELECT game_id,
			       (started_at AT TIME ZONE 'UTC')::date,
			       count(*),
			       count(finished_at),
			       count(*) FILTER (WHERE finished_at >= started_at),
			       coalesce(round(sum(EXTRACT(EPOCH FROM finished_at - started_at) * 1000)
			           FILTER (WHERE finished_at >= started_at)), 0)
			FROM expired_summary
			WHERE started_at IS NOT NULL
			GROUP BY 1, 2
			ON CONFLICT (game_id, day) DO UPDATE SET
			    sessions          = daily_game_stats.sessions          + EXCLUDED.sessions,
			    finished_sessions = daily_game_stats.finished_sessions + EXCLUDED.finished_sessions,
			    timed_sessions    = daily_game_stats.timed_sessions    + EXCLUDED.timed_sessions,
			    timed_duration_ms = daily_game_stats.timed_duration_ms + EXCLUDED.timed_duration_ms
			""";

	private static final String ROLL_UP_FUNNEL = """
			INSERT INTO daily_funnel_stats (game_id, day, max_step, sessions)
			SELECT game_id, (started_at AT TIME ZONE 'UTC')::date, coalesce(max_step, 0), count(*)
			FROM expired_summary
			WHERE started_at IS NOT NULL
			GROUP BY 1, 2, 3
			ON CONFLICT (game_id, day, max_step) DO UPDATE SET
			    sessions = daily_funnel_stats.sessions + EXCLUDED.sessions
			""";

	private static final String DELETE_EXPIRED = """
			DELETE FROM events WHERE session_id IN (SELECT session_id FROM expired_sessions)
			""";

	public record Result(int sessions, int events) {
	}

	private final JdbcClient jdbcClient;
	private final TransactionTemplate transactions;
	private final AnalyticsProperties properties;

	public EventRetentionService(JdbcClient jdbcClient, TransactionTemplate transactions,
			AnalyticsProperties properties) {
		this.jdbcClient = jdbcClient;
		this.transactions = transactions;
		this.properties = properties;
	}

	/** First UTC day whose raw events are kept; today counts as day one of the window. */
	public LocalDate firstRawDay(LocalDate today) {
		return today.minusDays(properties.retentionDays() - 1L);
	}

	/** Rolls up and deletes every session that started before the retention window. */
	public Result rollUpExpiredSessions(Instant now) {
		Instant cutoff = firstRawDay(now.atZone(ZoneOffset.UTC).toLocalDate()).atStartOfDay(ZoneOffset.UTC).toInstant();
		int sessions = 0;
		int events = 0;
		while (true) {
			Result batch = transactions.execute(status -> rollUpBatch(cutoff));
			if (batch == null || batch.sessions() == 0) {
				break;
			}
			sessions += batch.sessions();
			events += batch.events();
		}
		if (sessions > 0) {
			log.info("Rolled up %d expired sessions (%d events) older than %s".formatted(sessions, events, cutoff));
		}
		return new Result(sessions, events);
	}

	private Result rollUpBatch(Instant cutoff) {
		Boolean locked = jdbcClient.sql("SELECT pg_try_advisory_xact_lock(:key)")
			.param("key", LOCK_KEY)
			.query(Boolean.class)
			.single();
		if (!Boolean.TRUE.equals(locked)) {
			return new Result(0, 0); // another instance is working on it
		}
		jdbcClient.sql(SELECT_BATCH)
			.param("cutoff", Timestamp.from(cutoff))
			.param("limit", BATCH_SESSIONS)
			.update();
		int sessions = jdbcClient.sql("SELECT count(*) FROM expired_sessions").query(Integer.class).single();
		if (sessions == 0) {
			return new Result(0, 0);
		}
		jdbcClient.sql(SUMMARISE_SESSIONS).update();
		jdbcClient.sql(ROLL_UP_EVENT_COUNTS).update();
		jdbcClient.sql(ROLL_UP_SESSIONS).update();
		jdbcClient.sql(ROLL_UP_FUNNEL).update();
		int events = jdbcClient.sql(DELETE_EXPIRED).update();
		return new Result(sessions, events);
	}

}
