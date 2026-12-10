package com.playstats.player;

import java.time.Instant;

public record PlayerResponse(Long id, String username, String email, Role role, Instant createdAt) {

	public static PlayerResponse from(Player player) {
		return new PlayerResponse(player.getId(), player.getUsername(), player.getEmail(), player.getRole(),
				player.getCreatedAt());
	}

}
