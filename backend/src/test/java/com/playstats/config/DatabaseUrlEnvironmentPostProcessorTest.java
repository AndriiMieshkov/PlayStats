package com.playstats.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import java.util.function.Supplier;

import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.mock.env.MockEnvironment;

class DatabaseUrlEnvironmentPostProcessorTest {

	private static final String NEON_POOLED =
			"postgresql://neondb_owner:p%40ss+w0rd@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?channel_binding=require&sslmode=require";
	private static final String NEON_DIRECT =
			"postgresql://neondb_owner:secret@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require";

	private final DatabaseUrlEnvironmentPostProcessor processor =
			new DatabaseUrlEnvironmentPostProcessor(Supplier::get);

	@Test
	void convertsNeonConnectionStringToJdbcSettings() {
		Map<String, Object> properties = DatabaseUrlEnvironmentPostProcessor.toDataSourceProperties(NEON_POOLED);
		assertThat(properties).containsEntry("spring.datasource.url",
				"jdbc:postgresql://ep-x-pooler.eu-central-1.aws.neon.tech/neondb?channelBinding=require&sslmode=require");
		assertThat(properties).containsEntry("spring.datasource.username", "neondb_owner");
		// Percent-encoding is decoded; '+' stays literal
		assertThat(properties).containsEntry("spring.datasource.password", "p@ss+w0rd");
	}

	@Test
	void keepsAnExplicitPort() {
		assertThat(DatabaseUrlEnvironmentPostProcessor.toDataSourceProperties("postgres://u:p@db.example:6543/app"))
			.containsEntry("spring.datasource.url", "jdbc:postgresql://db.example:6543/app");
	}

	@Test
	void prefersTheUnpooledUrl() {
		MockEnvironment environment = new MockEnvironment()
			.withProperty("DATABASE_URL", NEON_POOLED)
			.withProperty("DATABASE_URL_UNPOOLED", NEON_DIRECT);
		processor.postProcessEnvironment(environment, new SpringApplication());
		assertThat(environment.getProperty("spring.datasource.url"))
			.isEqualTo("jdbc:postgresql://ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require");
		assertThat(environment.getProperty("spring.datasource.password")).isEqualTo("secret");
	}

	@Test
	void explicitDbUrlWins() {
		MockEnvironment environment = new MockEnvironment()
			.withProperty("DB_URL", "jdbc:postgresql://localhost:5432/playstats")
			.withProperty("DATABASE_URL", NEON_POOLED);
		processor.postProcessEnvironment(environment, new SpringApplication());
		assertThat(environment.getProperty("spring.datasource.url")).isNull();
	}

	@Test
	void doesNothingWithoutAConnectionString() {
		MockEnvironment environment = new MockEnvironment();
		processor.postProcessEnvironment(environment, new SpringApplication());
		assertThat(environment.getProperty("spring.datasource.url")).isNull();
	}

	@Test
	void rejectsOtherSchemesAndIncompleteUrls() {
		assertThatThrownBy(() -> DatabaseUrlEnvironmentPostProcessor.toDataSourceProperties("mysql://u:p@h/db"))
			.isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> DatabaseUrlEnvironmentPostProcessor.toDataSourceProperties("postgresql://h/db"))
			.isInstanceOf(IllegalArgumentException.class);
	}

}
