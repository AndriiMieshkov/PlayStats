package com.playstats.auth;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.Locale;
import java.util.Optional;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.playstats.auth.AuthDtos.AuthResponse;
import com.playstats.auth.AuthDtos.LoginRequest;
import com.playstats.auth.AuthDtos.RegisterRequest;
import com.playstats.common.ConflictException;
import com.playstats.common.FixedWindowRateLimiter;
import com.playstats.common.RateLimitExceededException;
import com.playstats.player.Player;
import com.playstats.player.PlayerRepository;
import com.playstats.player.PlayerResponse;

@Service
public class AuthService {

	private final PlayerRepository playerRepository;
	private final PasswordEncoder passwordEncoder;
	private final TokenService tokenService;
	private final FixedWindowRateLimiter loginLimiter;
	private final FixedWindowRateLimiter registrationLimiter;
	/** Compared against when the username doesn't exist, so both cases take the same time. */
	private final String dummyPasswordHash;

	public AuthService(PlayerRepository playerRepository, PasswordEncoder passwordEncoder,
			TokenService tokenService, AuthProperties properties) {
		this.playerRepository = playerRepository;
		this.passwordEncoder = passwordEncoder;
		this.tokenService = tokenService;
		this.loginLimiter = new FixedWindowRateLimiter(properties.maxLoginsPerMinute(), Clock.systemUTC());
		this.registrationLimiter = new FixedWindowRateLimiter(properties.maxRegistrationsPerMinute(), Clock.systemUTC());
		this.dummyPasswordHash = passwordEncoder.encode("dummy-password-for-timing");
	}

	@Transactional
	public AuthResponse register(RegisterRequest request, String clientIp) {
		if (!registrationLimiter.tryAcquire(clientIp)) {
			throw new RateLimitExceededException("registration", "Too many new accounts from this network, try again in a minute",
					Duration.ofMinutes(1));
		}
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
	public AuthResponse login(LoginRequest request, String clientIp) {
		if (!loginLimiter.tryAcquire(clientIp)) {
			throw new RateLimitExceededException("login", "Too many login attempts, try again in a minute",
					Duration.ofMinutes(1));
		}
		// Longer passwords can't match (registration enforces the limit) and BCrypt would reject them
		if (request.password().getBytes(StandardCharsets.UTF_8).length > AuthDtos.MAX_PASSWORD_BYTES) {
			throw invalidCredentials();
		}
		Optional<Player> player = playerRepository.findByUsernameIgnoreCase(request.username());
		// Always run one BCrypt comparison so response time doesn't reveal whether the username exists
		String hash = player.map(Player::getPasswordHash).orElse(dummyPasswordHash);
		boolean matches = passwordEncoder.matches(request.password(), hash);
		if (player.isEmpty() || !matches) {
			throw invalidCredentials();
		}
		return toResponse(player.get());
	}

	private static BadCredentialsException invalidCredentials() {
		return new BadCredentialsException("Invalid username or password");
	}

	private AuthResponse toResponse(Player player) {
		TokenService.IssuedToken token = tokenService.issue(player);
		return new AuthResponse(token.value(), token.expiresAt(), PlayerResponse.from(player));
	}

}
