package com.playstats.auth;

import java.nio.charset.StandardCharsets;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "playstats.jwt")
public record JwtProperties(String secret, Duration expiration) {

	/** HS256 needs a key of at least 256 bits. */
	private static final int MIN_SECRET_BYTES = 32;

	public JwtProperties {
		if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < MIN_SECRET_BYTES) {
			throw new IllegalStateException(
					"JWT_SECRET must be set and at least 32 bytes long (generate one with: openssl rand -base64 64)");
		}
		if (expiration == null) {
			expiration = Duration.ofMinutes(60);
		}
	}

	public byte[] secretBytes() {
		return secret.getBytes(StandardCharsets.UTF_8);
	}

}
