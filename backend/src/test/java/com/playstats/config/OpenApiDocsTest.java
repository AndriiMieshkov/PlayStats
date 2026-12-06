package com.playstats.config;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

import com.playstats.IntegrationTest;

@IntegrationTest
class OpenApiDocsTest {

	@Autowired
	private MockMvc mockMvc;

	@Test
	void apiDocsArePublicAndDescribeTheApi() throws Exception {
		mockMvc.perform(get("/v3/api-docs"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.info.title").value("PlayStats API"))
			.andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"))
			.andExpect(jsonPath("$.paths['/api/games/{slug}/scores'].post.security[0].bearerAuth").exists())
			.andExpect(jsonPath("$.paths['/api/games/{slug}/scores'].post.responses['422']").exists())
			.andExpect(jsonPath("$.components.schemas.EventRequest.properties.step.type").value("integer"));
	}

	@Test
	void swaggerUiIsPublic() throws Exception {
		mockMvc.perform(get("/swagger-ui/index.html")).andExpect(status().isOk());
	}

}
