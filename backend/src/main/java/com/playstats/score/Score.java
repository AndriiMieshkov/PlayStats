package com.playstats.score;

import java.time.Instant;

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

@Entity
@Table(name = "scores")
public class Score {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "player_id", nullable = false)
	private Player player;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "game_id", nullable = false)
	private Game game;

	@Column(nullable = false)
	private int score;

	@Column(name = "duration_ms", nullable = false)
	private int durationMs;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	protected Score() {
	}

	public Score(Player player, Game game, int score, int durationMs) {
		this.player = player;
		this.game = game;
		this.score = score;
		this.durationMs = durationMs;
		this.createdAt = Instant.now();
	}

	public Long getId() {
		return id;
	}

	public Player getPlayer() {
		return player;
	}

	public Game getGame() {
		return game;
	}

	public int getScore() {
		return score;
	}

	public int getDurationMs() {
		return durationMs;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

}
