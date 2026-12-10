package com.playstats.auth;

import java.time.Instant;
import java.util.List;

import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import com.playstats.player.Player;

@Service
public class TokenService {

	public static final String ISSUER = "playstats";
	/** Claim holding the player's roles; SecurityConfig maps it to ROLE_* authorities. */
	public static final String ROLES_CLAIM = "roles";

	private final JwtEncoder jwtEncoder;
	private final JwtProperties jwtProperties;

	public TokenService(JwtEncoder jwtEncoder, JwtProperties jwtProperties) {
		this.jwtEncoder = jwtEncoder;
		this.jwtProperties = jwtProperties;
	}

	public record IssuedToken(String value, Instant expiresAt) {
	}

	public IssuedToken issue(Player player) {
		Instant now = Instant.now();
		Instant expiresAt = now.plus(jwtProperties.expiration());
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.issuer(ISSUER)
			.subject(player.getId().toString())
			.issuedAt(now)
			.expiresAt(expiresAt)
			.claim("username", player.getUsername())
			// Signed with the server secret, so a client can't add a role; a role change applies at the next login
			.claim(ROLES_CLAIM, List.of(player.getRole().name()))
			.build();
		JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
		String token = jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
		return new IssuedToken(token, expiresAt);
	}

}
