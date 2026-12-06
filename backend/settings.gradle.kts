plugins {
	// Downloads the JDK required by the toolchain (Java 21) if it isn't installed locally
	id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

rootProject.name = "backend"
