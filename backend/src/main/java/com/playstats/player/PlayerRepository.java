package com.playstats.player;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PlayerRepository extends JpaRepository<Player, Long> {

	Optional<Player> findByUsername(String username);

	boolean existsByUsername(String username);

	boolean existsByEmail(String email);

}
