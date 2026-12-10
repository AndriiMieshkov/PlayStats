package com.playstats.live;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.playstats.common.NotFoundException;
import com.playstats.game.GameRepository;

import jakarta.servlet.http.HttpServletRequest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Live updates")
public class LiveController {

	private final GameRepository gameRepository;
	private final LiveUpdates liveUpdates;

	public LiveController(GameRepository gameRepository, LiveUpdates liveUpdates) {
		this.gameRepository = gameRepository;
		this.liveUpdates = liveUpdates;
	}

	@Operation(summary = "Live updates for a game (Server-Sent Events)",
			description = "A text/event-stream with events `score` {username, score} when a score is saved, "
					+ "`activity` {type: start|finish|quit} when a play session changes, and `leaderboard` {} when "
					+ "scores are removed. Use the browser's EventSource; it reconnects by itself. Open streams are "
					+ "limited per IP.")
	@ApiResponse(responseCode = "200", description = "Event stream")
	@ApiResponse(responseCode = "404", description = "Unknown game")
	@ApiResponse(responseCode = "429", description = "Too many open streams")
	@GetMapping(path = "/api/games/{slug}/live", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	public ResponseEntity<SseEmitter> live(@PathVariable String slug, HttpServletRequest request) {
		gameRepository.findBySlug(slug).orElseThrow(() -> new NotFoundException("Game not found: " + slug));
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noCache())
			.header("X-Accel-Buffering", "no") // tell reverse proxies not to buffer the stream
			.body(liveUpdates.subscribe(slug, request.getRemoteAddr()));
	}

}
