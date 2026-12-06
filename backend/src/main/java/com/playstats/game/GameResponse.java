package com.playstats.game;

public record GameResponse(String slug, String name, String description, int maxScore) {

	public static GameResponse from(Game game) {
		return new GameResponse(game.getSlug(), game.getName(), game.getDescription(), game.getMaxScore());
	}

}
