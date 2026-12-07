package com.playstats.analytics;

import java.time.Instant;
import java.util.UUID;

import com.playstats.game.Game;
import com.playstats.player.Player;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * One analytics event from a play session. Mapped for JPQL lookups only: rows are written with
 * {@link EventRepository#insertIfNew} (deduplicated) and read through SQL aggregates.
 */
@Entity
@Table(name = "events")
public class Event {

	/** Types: start, progress, finish, quit (validated in EventRequest and by a DB check constraint). */
	public static final String PROGRESS = "progress";

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "game_id", nullable = false)
	private Game game;

	/** Null for anonymous players. */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "player_id")
	private Player player;

	@Column(name = "session_id", nullable = false)
	private UUID sessionId;

	@Column(nullable = false, length = 16)
	private String type;

	private Integer step;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	protected Event() {
	}

}
