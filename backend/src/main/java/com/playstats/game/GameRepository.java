package com.playstats.game;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GameRepository extends JpaRepository<Game, Long> {

	Optional<Game> findBySlug(String slug);

	List<Game> findAllByOrderByNameAsc();

}
