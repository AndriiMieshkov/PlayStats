package com.playstats.admin;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Promotes the players listed in ADMIN_USERNAMES at startup. There is no API to grant roles, so an attacker
 * with a player account has no path to admin; the list lives in the host's environment, not in the repository.
 * Register the account first, then set the variable (the host restarts the service when it changes).
 */
@Component
public class AdminBootstrap {

	private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

	private final AdminRepository adminRepository;
	private final AdminProperties properties;

	public AdminBootstrap(AdminRepository adminRepository, AdminProperties properties) {
		this.adminRepository = adminRepository;
		this.properties = properties;
	}

	@EventListener(ApplicationReadyEvent.class)
	public void promoteConfiguredAdmins() {
		if (properties.usernames().isEmpty()) {
			return;
		}
		int promoted = adminRepository.promoteToAdmin(properties.usernames());
		log.info("Admin role: {} of {} configured usernames found", promoted, properties.usernames().size());
	}

}
