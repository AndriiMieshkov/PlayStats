package com.playstats.puzzle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;
import com.playstats.IntegrationTest;
import com.playstats.TestAuth;
import com.playstats.TestAuth.TestPlayer;
import com.playstats.TestSessions;

@IntegrationTest
class QueenBeesIntegrationTest {

	private static final String GAME = QueenBeesService.GAME;

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private QueenBeesService service;

	private TestPlayer player;

	private UUID session;

	@BeforeEach
	void setUp() throws Exception {
		player = TestAuth.registerPlayer(mockMvc);
		session = TestSessions.startedAgo(jdbc, GAME, player.id(), Duration.ofMinutes(10));
	}

	@Test
	void fullRunIsTimedAndScoredByTheServer() throws Exception {
		int[] expectedSizes = { 6, 7, 8 };
		int[] expectedPoints = { 1000 - 5 * 60, 1500 - 5 * 60, 2000 - 5 * 60 };
		int total = 0;
		for (int board = 1; board <= 3; board++) {
			QueensPuzzle puzzle = fetchBoard(session, board, player.authHeader());
			assertThat(puzzle.size()).isEqualTo(expectedSizes[board - 1]);
			issuedAgo(session, board, Duration.ofSeconds(60));

			total += expectedPoints[board - 1];
			solve(session, board, solutionOf(puzzle), player.authHeader())
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.points").value(expectedPoints[board - 1]))
				.andExpect(jsonPath("$.timeMs", Matchers.greaterThanOrEqualTo(60_000)))
				.andExpect(jsonPath("$.totalPoints").value(total))
				.andExpect(jsonPath("$.runComplete").value(board == 3));
		}

		submitScore(session, total + 1)
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Score doesn't match what the server recorded for this session"));
		submitScore(session, total).andExpect(status().isCreated()).andExpect(jsonPath("$.score").value(total));
	}

	@Test
	void boardNeverRevealsTheSolution() throws Exception {
		String body = boardRequest(session, 1, player.authHeader()).andExpect(status().isOk())
			.andReturn().getResponse().getContentAsString();
		assertThat(body).doesNotContain("solution", "seed", "queens");
		assertThat(JsonPath.<List<?>>read(body, "$.regions")).hasSize(6);
	}

	@Test
	void askingAgainReturnsTheSameBoardAndClock() throws Exception {
		QueensPuzzle first = fetchBoard(session, 1, player.authHeader());
		Instant issuedAt = issuedAt(session, 1);
		QueensPuzzle again = fetchBoard(session, 1, player.authHeader());

		assertThat(again.letters()).isEqualTo(first.letters());
		assertThat(issuedAt(session, 1)).isEqualTo(issuedAt);
	}

	@Test
	void boardsAreIssuedInOrder() throws Exception {
		boardRequest(session, 2, player.authHeader())
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value("Solve board 1 first"));
		fetchBoard(session, 1, player.authHeader());
		boardRequest(session, 2, player.authHeader()).andExpect(status().isConflict());

		boardRequest(session, 0, player.authHeader()).andExpect(status().isBadRequest());
		boardRequest(session, 4, player.authHeader()).andExpect(status().isBadRequest());
	}

	@Test
	void wrongAnswersAreRejectedAndCapped() throws Exception {
		QueensPuzzle puzzle = fetchBoard(session, 1, player.authHeader());
		issuedAgo(session, 1, Duration.ofSeconds(30));
		int[] wrong = { 0, 1, 2, 3, 4, 5 };
		for (int i = 0; i < QueenBeesService.MAX_WRONG_ATTEMPTS; i++) {
			solve(session, 1, wrong, player.authHeader())
				.andExpect(status().isUnprocessableContent())
				.andExpect(jsonPath("$.detail").value("That is not a solution"));
		}
		// Even the right answer is refused now: guessing doesn't pay
		solve(session, 1, solutionOf(puzzle), player.authHeader())
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value("Too many wrong answers for this board"));
	}

	@Test
	void instantSolutionsAreRejected() throws Exception {
		QueensPuzzle puzzle = fetchBoard(session, 1, player.authHeader());
		solve(session, 1, solutionOf(puzzle), player.authHeader())
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Solved faster than a person can"));
	}

	@Test
	void solvingTwiceReturnsTheFirstResult() throws Exception {
		QueensPuzzle puzzle = fetchBoard(session, 1, player.authHeader());
		issuedAgo(session, 1, Duration.ofSeconds(20));
		solve(session, 1, solutionOf(puzzle), player.authHeader()).andExpect(jsonPath("$.points").value(900));
		issuedAgo(session, 1, Duration.ofSeconds(100));
		solve(session, 1, solutionOf(puzzle), player.authHeader())
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.points").value(900))
			.andExpect(jsonPath("$.totalPoints").value(900));
	}

	@Test
	void scoreNeedsEveryBoardSolved() throws Exception {
		QueensPuzzle puzzle = fetchBoard(session, 1, player.authHeader());
		issuedAgo(session, 1, Duration.ofSeconds(60));
		solve(session, 1, solutionOf(puzzle), player.authHeader()).andExpect(status().isOk());

		submitScore(session, 700)
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail").value("Solve all 3 boards before saving a score"));
	}

	@Test
	void boardsNeedAStartedSessionOfThisGameAndPlayer() throws Exception {
		boardRequest(UUID.randomUUID(), 1, player.authHeader())
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.detail").value("No started play session found"));

		TestPlayer other = TestAuth.registerPlayer(mockMvc);
		boardRequest(session, 1, other.authHeader()).andExpect(status().isNotFound());
		boardRequest(session, 1, null).andExpect(status().isNotFound());

		UUID otherGame = TestSessions.startedAgo(jdbc, "memory-flip", player.id(), Duration.ofMinutes(1));
		boardRequest(otherGame, 1, player.authHeader()).andExpect(status().isNotFound());

		UUID expired = TestSessions.startedAgo(jdbc, GAME, player.id(), Duration.ofHours(25));
		boardRequest(expired, 1, player.authHeader())
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value("Play session has expired"));
	}

	@Test
	void anonymousPlayersCanPlay() throws Exception {
		UUID anonymous = TestSessions.startedAgo(jdbc, GAME, null, Duration.ofMinutes(5));
		QueensPuzzle puzzle = fetchBoard(anonymous, 1, null);
		issuedAgo(anonymous, 1, Duration.ofSeconds(10));
		solve(anonymous, 1, solutionOf(puzzle), null).andExpect(status().isOk());
	}

	@Test
	void solutionForABoardNotIssuedIsNotFound() throws Exception {
		solve(session, 1, new int[] { 1, 3, 5, 0, 2, 4 }, player.authHeader())
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.detail").value("Board 1 was not issued to this session"));
	}

	@Test
	void malformedSolutionsAreBadRequests() throws Exception {
		fetchBoard(session, 1, player.authHeader());
		for (String body : List.of("{}", "{\"queens\": []}", "{\"queens\": \"abc\"}")) {
			mockMvc.perform(withAuth(post(solutionPath(session, 1)), player.authHeader())
				.contentType(MediaType.APPLICATION_JSON)
				.content(body))
				.andExpect(status().isBadRequest());
		}
		mockMvc.perform(post("/api/games/queen-bees/sessions/not-a-uuid/boards/1"))
			.andExpect(status().isBadRequest());
	}

	@Test
	void oldBoardsAreDeleted() throws Exception {
		fetchBoard(session, 1, player.authHeader());
		issuedAgo(session, 1, Duration.ofDays(3));

		assertThat(service.deleteOldBoards(Instant.now())).isPositive();
		assertThat(jdbc.queryForObject("SELECT count(*) FROM puzzles WHERE session_id = ?", Integer.class, session))
			.isZero();
	}

	@Test
	void pointsDropWithTimeDownToAQuarter() {
		assertThat(QueenBeesService.points(1, Duration.ofSeconds(3))).isEqualTo(985);
		assertThat(QueenBeesService.points(3, Duration.ofSeconds(100))).isEqualTo(1500);
		assertThat(QueenBeesService.points(1, Duration.ofHours(1))).isEqualTo(250);
		assertThat(QueenBeesService.points(3, Duration.ofHours(1))).isEqualTo(500);
	}

	// ---------- helpers ----------

	private QueensPuzzle fetchBoard(UUID sessionId, int board, String auth) throws Exception {
		String body = boardRequest(sessionId, board, auth).andExpect(status().isOk())
			.andReturn().getResponse().getContentAsString();
		int size = JsonPath.read(body, "$.size");
		List<List<Integer>> rows = JsonPath.read(body, "$.regions");
		int[] regions = rows.stream().flatMap(List::stream).mapToInt(Integer::intValue).toArray();
		return new QueensPuzzle(size, regions);
	}

	private ResultActions boardRequest(UUID sessionId, int board, String auth) throws Exception {
		return mockMvc.perform(withAuth(post("/api/games/queen-bees/sessions/{session}/boards/{board}", sessionId,
				board), auth));
	}

	private ResultActions solve(UUID sessionId, int board, int[] queens, String auth) throws Exception {
		return mockMvc.perform(withAuth(post(solutionPath(sessionId, board)), auth)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"queens\": " + Arrays.toString(queens) + "}"));
	}

	private ResultActions submitScore(UUID sessionId, int score) throws Exception {
		return mockMvc.perform(post("/api/games/{slug}/scores", GAME)
			.header(HttpHeaders.AUTHORIZATION, player.authHeader())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"score\": %d, \"sessionId\": \"%s\"}".formatted(score, sessionId)));
	}

	private static String solutionPath(UUID sessionId, int board) {
		return "/api/games/queen-bees/sessions/" + sessionId + "/boards/" + board + "/solution";
	}

	private static MockHttpServletRequestBuilder withAuth(MockHttpServletRequestBuilder request, String auth) {
		return auth == null ? request : request.header(HttpHeaders.AUTHORIZATION, auth);
	}

	/** What a player works out: the board's only solution. */
	private static int[] solutionOf(QueensPuzzle puzzle) {
		return QueensSolver.solve(puzzle, 1).get(0);
	}

	/** Moves the board's clock back so tests don't wait for the minimum solve time. */
	private void issuedAgo(UUID sessionId, int board, Duration ago) {
		jdbc.update("UPDATE puzzles SET issued_at = ? WHERE session_id = ? AND board = ?",
				Timestamp.from(Instant.now().minus(ago)), sessionId, board);
	}

	private Instant issuedAt(UUID sessionId, int board) {
		return jdbc.queryForObject("SELECT issued_at FROM puzzles WHERE session_id = ? AND board = ?",
				Timestamp.class, sessionId, board).toInstant();
	}

}
