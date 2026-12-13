package com.playstats.game;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

import com.playstats.IntegrationTest;

@IntegrationTest
class GameControllerTest {

	@Autowired
	private MockMvc mockMvc;

	@Test
	void listsSeededGamesWithoutAuth() throws Exception {
		mockMvc.perform(get("/api/games"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.length()").value(5))
			.andExpect(jsonPath("$[0].slug").value("dodge-runner"))
			.andExpect(jsonPath("$[0].name").value("Dodge Runner"))
			.andExpect(jsonPath("$[0].maxScore").value(100000))
			// Plausibility limits are internal and not exposed
			.andExpect(jsonPath("$[0].minDurationMs").doesNotExist())
			.andExpect(jsonPath("$[1].slug").value("hive-mind"))
			.andExpect(jsonPath("$[3].slug").value("queen-bees"));
	}

}
