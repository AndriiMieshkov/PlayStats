package com.playstats.game;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** A playable game. Rows are seeded by Flyway migrations, so the entity is read-only. */
@Entity
@Table(name = "games")
public class Game {

	@Id
	private Long id;

	@Column(nullable = false, unique = true, length = 32)
	private String slug;

	@Column(nullable = false, length = 64)
	private String name;

	@Column(nullable = false)
	private String description;

	@Column(name = "max_score", nullable = false)
	private int maxScore;

	@Column(name = "min_duration_ms", nullable = false)
	private int minDurationMs;

	@Column(name = "max_score_per_second", nullable = false, precision = 10, scale = 2)
	private BigDecimal maxScorePerSecond;

	protected Game() {
	}

	public Long getId() {
		return id;
	}

	public String getSlug() {
		return slug;
	}

	public String getName() {
		return name;
	}

	public String getDescription() {
		return description;
	}

	public int getMaxScore() {
		return maxScore;
	}

	public int getMinDurationMs() {
		return minDurationMs;
	}

	public BigDecimal getMaxScorePerSecond() {
		return maxScorePerSecond;
	}

}
