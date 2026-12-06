package com.playstats.auth;

import java.util.Locale;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.playstats.auth.AuthDtos.AuthResponse;
import com.playstats.auth.AuthDtos.LoginRequest;
import com.playstats.auth.AuthDtos.RegisterRequest;
import com.playstats.common.ConflictException;
import com.playstats.player.Player;
import com.playstats.player.PlayerRepository;
import com.playstats.player.PlayerResponse;

@Service
public class AuthService {

	private final PlayerRepository playerRepository;
	private final PasswordEncoder passwordEncoder;
	private final TokenService tokenService;

	public AuthService(PlayerRepository playerRepository, PasswordEncoder passwordEncoder,
			TokenService tokenService) {
		this.playerRepository = playerRepository;
		this.passwordEncoder = passwordEncoder;
		this.tokenService = tokenService;
	}

	@Transactional
	public AuthResponse register(RegisterRequest request) {
		String email = request.email().trim().toLowerCase(Locale.ROOT);
		if (playerRepository.existsByUsernameIgnoreCase(request.username())) {
			throw new ConflictException("Username is already taken");
		}
		if (playerRepository.existsByEmail(email)) {
			throw new ConflictException("Email is already registered");
		}
		Player player;
		try {
			player = playerRepository.saveAndFlush(
					new Player(request.username(), email, passwordEncoder.encode(request.password())));
		}
		catch (DataIntegrityViolationException ex) {
			// Two registrations with the same username/email raced past the checks above
			throw new ConflictException("Username or email is already registered");
		}
		return toResponse(player);
	}

	@Transactional(readOnly = true)
	public AuthResponse login(LoginRequest request) {
		Player player = playerRepository.findByUsernameIgnoreCase(request.username())
			.filter(p -> passwordEncoder.matches(request.password(), p.getPasswordHash()))
			.orElseThrow(() -> new BadCredentialsException("Invalid username or password"));
		return toResponse(player);
	}

	private AuthResponse toResponse(Player player) {
		TokenService.IssuedToken token = tokenService.issue(player);
		return new AuthResponse(token.value(), token.expiresAt(), PlayerResponse.from(player));
	}

}
