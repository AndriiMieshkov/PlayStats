package com.playstats.config;

import java.time.Clock;
import java.util.List;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.playstats.auth.JwtProperties;
import com.playstats.auth.TokenService;
import com.playstats.common.ClientIpFilter;
import com.playstats.common.PlayStatsMetrics;
import com.playstats.common.RequestGuardFilter;
import com.playstats.common.RequestGuardProperties;
import com.playstats.common.RequestLoggingFilter;
import com.playstats.player.Role;

@Configuration
public class SecurityConfig {

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http, RequestGuardProperties guard, PlayStatsMetrics metrics)
			throws Exception {
		http
			// Runs after CORS so even a 429 carries CORS headers the browser can read.
			// Created here (not as a @Bean) so Spring Boot doesn't also register it as a servlet filter.
			.addFilterAfter(new RequestGuardFilter(guard.requestsPerMinute(), guard.maxBodyBytes(), Clock.systemUTC(),
					() -> metrics.rateLimited("requests")), CorsFilter.class)
			.csrf(csrf -> csrf.disable()) // stateless API with bearer tokens, no cookies
			.cors(Customizer.withDefaults())
			.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.authorizeHttpRequests(auth -> auth
				.requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login").permitAll()
				.requestMatchers(HttpMethod.GET, "/api/games", "/api/games/*/leaderboard", "/api/games/*/stats",
						"/api/games/*/live")
				.permitAll()
				.requestMatchers(HttpMethod.POST, "/api/games/*/events").permitAll()
				// Queen Bees boards can be played anonymously, like events (scores still need a login)
				.requestMatchers(HttpMethod.POST, "/api/games/queen-bees/sessions/*/boards/*",
						"/api/games/queen-bees/sessions/*/boards/*/solution")
				.permitAll()
				.requestMatchers("/api/health", "/actuator/health/**", "/error").permitAll()
				.requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
				// Moderation and operational metrics (/actuator/metrics, /actuator/prometheus)
				.requestMatchers("/api/admin/**", "/actuator/**").hasRole(Role.ADMIN.name())
				.anyRequest().authenticated())
			.oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(rolesFromToken())));
		return http.build();
	}

	/** Runs before everything else so rate limits and logs see the visitor's IP (see ClientIpFilter). */
	@Bean
	FilterRegistrationBean<ClientIpFilter> clientIpFilter(@Value("${playstats.client-ip.header:}") String header,
			@Value("${playstats.client-ip.debug:false}") boolean debug) {
		FilterRegistrationBean<ClientIpFilter> registration = new FilterRegistrationBean<>(new ClientIpFilter(header, debug));
		registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
		return registration;
	}

	/** Request id + one log line per API request; runs right after ClientIpFilter. */
	@Bean
	FilterRegistrationBean<RequestLoggingFilter> requestLoggingFilter() {
		FilterRegistrationBean<RequestLoggingFilter> registration = new FilterRegistrationBean<>(new RequestLoggingFilter());
		registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);
		return registration;
	}

	/** The JWT "roles" claim (e.g. ["ADMIN"]) becomes ROLE_ADMIN, used by hasRole(...). */
	private static JwtAuthenticationConverter rolesFromToken() {
		JwtGrantedAuthoritiesConverter authorities = new JwtGrantedAuthoritiesConverter();
		authorities.setAuthoritiesClaimName(TokenService.ROLES_CLAIM);
		authorities.setAuthorityPrefix("ROLE_");
		JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
		converter.setJwtGrantedAuthoritiesConverter(authorities);
		return converter;
	}

	@Bean
	PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder();
	}

	@Bean
	JwtEncoder jwtEncoder(JwtProperties properties) {
		return new NimbusJwtEncoder(new ImmutableSecret<>(secretKey(properties)));
	}

	@Bean
	JwtDecoder jwtDecoder(JwtProperties properties) {
		NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(secretKey(properties))
			.macAlgorithm(MacAlgorithm.HS256)
			.build();
		decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(TokenService.ISSUER));
		return decoder;
	}

	/**
	 * Only the listed front-end origins (dashboard, games) may call the API from a browser.
	 * Tokens travel in the Authorization header, not cookies, so credentials stay disabled.
	 */
	@Bean
	CorsConfigurationSource corsConfigurationSource(
			@Value("${playstats.cors.allowed-origins}") List<String> allowedOrigins) {
		List<String> origins = allowedOrigins.stream().map(String::trim).filter(o -> !o.isEmpty()).toList();
		if (origins.contains("*")) {
			throw new IllegalStateException("CORS_ALLOWED_ORIGINS must list exact origins, not '*'");
		}
		CorsConfiguration config = new CorsConfiguration();
		config.setAllowedOrigins(origins);
		config.setAllowedMethods(List.of("GET", "POST", "DELETE", "OPTIONS")); // DELETE: admin moderation
		config.setAllowedHeaders(List.of("Authorization", "Content-Type"));
		config.setExposedHeaders(List.of("Retry-After", RequestLoggingFilter.HEADER));
		config.setMaxAge(3600L);
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/api/**", config);
		return source;
	}

	private static SecretKey secretKey(JwtProperties properties) {
		return new SecretKeySpec(properties.secretBytes(), "HmacSHA256");
	}

}
