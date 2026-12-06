package com.playstats.game;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/games")
public class GameController {

	private final GameRepository gameRepository;

	public GameController(GameRepository gameRepository) {
		this.gameRepository = gameRepository;
	}

	@GetMapping
	public List<GameResponse> list() {
		return gameRepository.findAllByOrderByNameAsc().stream().map(GameResponse::from).toList();
	}

}
