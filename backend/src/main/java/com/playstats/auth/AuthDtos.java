package com.playstats.auth;

import java.time.Instant;

import com.playstats.player.PlayerResponse;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class AuthDtos {

	private AuthDtos() {
	}

	public record RegisterRequest(
			@NotBlank @Size(min = 3, max = 32)
			@Pattern(regexp = "^[A-Za-z0-9_]+$", message = "may contain only letters, digits and underscores")
			String username,

			@NotBlank @Email @Size(max = 255)
			String email,

			// BCrypt only uses the first 72 bytes of a password
			@NotBlank @Size(min = 8, max = 72)
			String password) {
	}

	public record LoginRequest(@NotBlank String username, @NotBlank String password) {
	}

	public record AuthResponse(String token, Instant expiresAt, PlayerResponse player) {
	}

}
