package com.playstats.leaderboard;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.stream.IntStream;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.playstats.common.NotFoundException;
import com.playstats.game.Game;
import com.playstats.game.GameRepository;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

@RestController
public class LeaderboardController {

	public record Entry(int rank, String username, int score, Instant achievedAt) {
	}

	/** @param since start of the period, or null for all time */
	public record LeaderboardResponse(String game, String period, Instant since, List<Entry> entries) {
	}

	private final GameRepository gameRepository;
	private final LeaderboardRepository leaderboardRepository;

	public LeaderboardController(GameRepository gameRepository, LeaderboardRepository leaderboardRepository) {
		this.gameRepository = gameRepository;
		this.leaderboardRepository = leaderboardRepository;
	}

	@GetMapping("/api/games/{slug}/leaderboard")
	public LeaderboardResponse leaderboard(@PathVariable String slug,
			@RequestParam(defaultValue = "all") LeaderboardPeriod period,
			@RequestParam(defaultValue = "10") @Min(1) @Max(100) int limit) {
		Game game = gameRepository.findBySlug(slug)
			.orElseThrow(() -> new NotFoundException("Game not found: " + slug));
		Instant since = period.startOf(Instant.now());
		List<LeaderboardRepository.Row> rows = leaderboardRepository.findTopScores(game.getId(), since, limit);
		List<Entry> entries = IntStream.range(0, rows.size())
			.mapToObj(i -> new Entry(i + 1, rows.get(i).username(), rows.get(i).score(), rows.get(i).achievedAt()))
			.toList();
		return new LeaderboardResponse(game.getSlug(), period.name().toLowerCase(Locale.ROOT), since, entries);
	}

}
