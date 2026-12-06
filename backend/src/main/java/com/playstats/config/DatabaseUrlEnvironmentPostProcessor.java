package com.playstats.config;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.apache.commons.logging.Log;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.boot.logging.DeferredLogFactory;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.util.StringUtils;

/**
 * Lets the app connect with a Neon-style connection string ({@code postgresql://user:pass@host/db?sslmode=require}),
 * as written by {@code neon env pull} or pasted into a host's settings.
 * <p>
 * An explicit {@code DB_URL} (JDBC URL, used for the local Docker database) always wins. Otherwise
 * {@code DATABASE_URL_UNPOOLED} is preferred over {@code DATABASE_URL}, because Flyway migrations should not go
 * through a connection pooler.
 */
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

	static final List<String> SOURCES = List.of("DATABASE_URL_UNPOOLED", "DATABASE_URL");

	/** libpq query parameter names whose JDBC names differ. */
	private static final Map<String, String> PARAMETER_NAMES = Map.of("channel_binding", "channelBinding");

	private final Log log;

	public DatabaseUrlEnvironmentPostProcessor(DeferredLogFactory logFactory) {
		this.log = logFactory.getLog(DatabaseUrlEnvironmentPostProcessor.class);
	}

	@Override
	public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
		String dbUrl = environment.getProperty("DB_URL");
		if (StringUtils.hasText(dbUrl)) {
			// Says which setting won, so a stale DB_URL on a host is easy to spot in the logs
			log.info("Database from DB_URL: " + dbUrl.replaceAll("\\?.*", "") + ", user "
					+ environment.getProperty("POSTGRES_USER", "(default)"));
			return;
		}
		for (String source : SOURCES) {
			String url = environment.getProperty(source);
			if (StringUtils.hasText(url)) {
				Map<String, Object> properties = toDataSourceProperties(url);
				environment.getPropertySources()
					.addFirst(new MapPropertySource("databaseUrl(" + source + ")", properties));
				log.info("Database from " + source + ": "
						+ properties.get("spring.datasource.url").toString().replaceAll("\\?.*", "") + ", user "
						+ properties.get("spring.datasource.username"));
				return;
			}
		}
	}

	/** Runs after .env and application.yml are loaded, so their values are visible here. */
	@Override
	public int getOrder() {
		return ConfigDataEnvironmentPostProcessor.ORDER + 1;
	}

	/** Converts {@code postgres(ql)://user:pass@host[:port]/db?params} to Spring datasource properties. */
	static Map<String, Object> toDataSourceProperties(String connectionString) {
		URI uri = URI.create(connectionString.trim());
		if (!"postgresql".equals(uri.getScheme()) && !"postgres".equals(uri.getScheme())) {
			throw new IllegalArgumentException("Expected a postgresql:// connection string");
		}
		if (uri.getHost() == null || uri.getRawUserInfo() == null || !StringUtils.hasText(uri.getPath())) {
			throw new IllegalArgumentException("Connection string needs user, host and database");
		}

		StringBuilder jdbc = new StringBuilder("jdbc:postgresql://").append(uri.getHost());
		if (uri.getPort() != -1) {
			jdbc.append(':').append(uri.getPort());
		}
		jdbc.append(uri.getRawPath());
		if (uri.getRawQuery() != null) {
			List<String> parameters = new ArrayList<>();
			for (String parameter : uri.getRawQuery().split("&")) {
				String[] pair = parameter.split("=", 2);
				String name = PARAMETER_NAMES.getOrDefault(pair[0], pair[0]);
				parameters.add(pair.length == 2 ? name + "=" + pair[1] : name);
			}
			jdbc.append('?').append(String.join("&", parameters));
		}

		String[] userInfo = uri.getRawUserInfo().split(":", 2);
		Map<String, Object> properties = new LinkedHashMap<>();
		properties.put("spring.datasource.url", jdbc.toString());
		properties.put("spring.datasource.username", decode(userInfo[0]));
		properties.put("spring.datasource.password", userInfo.length == 2 ? decode(userInfo[1]) : "");
		return properties;
	}

	private static String decode(String value) {
		// URLDecoder turns '+' into a space; in a URI user-info '+' is literal
		return URLDecoder.decode(value.replace("+", "%2B"), StandardCharsets.UTF_8);
	}

}
