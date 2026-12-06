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

/** One analytics event from a play session. Write-only from the app; read via SQL aggregates. */
@Entity
@Table(name = "events")
public class Event {

	public static final String START = "start";
	public static final String PROGRESS = "progress";
	public static final String FINISH = "finish";
	public static final String QUIT = "quit";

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

	public Event(Game game, Player player, UUID sessionId, String type, Integer step) {
		this.game = game;
		this.player = player;
		this.sessionId = sessionId;
		this.type = type;
		this.step = step;
		this.createdAt = Instant.now();
	}

	public Long getId() {
		return id;
	}

}
