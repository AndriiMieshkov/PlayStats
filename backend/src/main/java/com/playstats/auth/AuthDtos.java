package com.playstats.auth;

import java.time.Instant;

import com.playstats.common.validation.MaxUtf8Bytes;
import com.playstats.player.PlayerResponse;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class AuthDtos {

	/** BCrypt only uses (and Spring Security only accepts) the first 72 bytes of a password. */
	public static final int MAX_PASSWORD_BYTES = 72;

	private AuthDtos() {
	}

	public record RegisterRequest(
			@NotBlank @Size(min = 3, max = 32)
			@Pattern(regexp = "^[A-Za-z0-9_]+$", message = "may contain only letters, digits and underscores")
			String username,

			@NotBlank @Email @Size(max = 255)
			String email,

			@NotBlank @Size(min = 8) @MaxUtf8Bytes(MAX_PASSWORD_BYTES)
			String password) {
	}

	public record LoginRequest(@NotBlank String username, @NotBlank String password) {
	}

	public record AuthResponse(String token, Instant expiresAt, PlayerResponse player) {
	}

}
