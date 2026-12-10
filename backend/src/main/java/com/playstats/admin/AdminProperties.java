package com.playstats.admin;

import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** @param usernames players promoted to ADMIN at startup (ADMIN_USERNAMES, comma-separated, case-insensitive) */
@ConfigurationProperties(prefix = "playstats.admin")
public record AdminProperties(List<String> usernames) {

	public AdminProperties {
		usernames = usernames == null ? List.of()
				: usernames.stream().map(String::trim).filter(name -> !name.isEmpty()).toList();
	}

}
