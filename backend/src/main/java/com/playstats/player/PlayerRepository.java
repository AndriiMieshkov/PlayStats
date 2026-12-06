package com.playstats.player;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PlayerRepository extends JpaRepository<Player, Long> {

	// lower() matches the uq_players_username_lower index
	@Query("SELECT p FROM Player p WHERE lower(p.username) = lower(:username)")
	Optional<Player> findByUsernameIgnoreCase(String username);

	@Query("SELECT count(p) > 0 FROM Player p WHERE lower(p.username) = lower(:username)")
	boolean existsByUsernameIgnoreCase(String username);

	boolean existsByEmail(String email);

}
