package com.playstats.game;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Games")
@RequestMapping("/api/games")
public class GameController {

	private final GameRepository gameRepository;

	public GameController(GameRepository gameRepository) {
		this.gameRepository = gameRepository;
	}

	@Operation(summary = "List games")
	@GetMapping
	public List<GameResponse> list() {
		return gameRepository.findAllByOrderByNameAsc().stream().map(GameResponse::from).toList();
	}

}
