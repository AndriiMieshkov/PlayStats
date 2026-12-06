package com.playstats.config;

import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityScheme;

/**
 * OpenAPI metadata. Docs: /swagger-ui.html (UI) and /v3/api-docs (JSON).
 * Protected endpoints reference the "bearerAuth" scheme via @SecurityRequirement.
 */
@Configuration
@OpenAPIDefinition(info = @Info(title = "PlayStats API", version = "v1",
		description = "Mini-game platform: player accounts, score submission, leaderboards and gameplay analytics."))
@SecurityScheme(name = OpenApiConfig.BEARER_AUTH, type = SecuritySchemeType.HTTP, scheme = "bearer",
		bearerFormat = "JWT", description = "Token from /api/auth/register or /api/auth/login")
public class OpenApiConfig {

	public static final String BEARER_AUTH = "bearerAuth";

}
