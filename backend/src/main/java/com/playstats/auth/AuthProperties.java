package com.playstats.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Per-client-IP limits that slow down brute-force logins and bulk account creation.
 * @param maxLoginsPerMinute login attempts per IP per minute
 * @param maxRegistrationsPerMinute new accounts per IP per minute
 */
@ConfigurationProperties(prefix = "playstats.auth")
public record AuthProperties(int maxLoginsPerMinute, int maxRegistrationsPerMinute) {

	public AuthProperties {
		if (maxLoginsPerMinute <= 0) {
			maxLoginsPerMinute = 10;
		}
		if (maxRegistrationsPerMinute <= 0) {
			maxRegistrationsPerMinute = 5;
		}
	}

}
