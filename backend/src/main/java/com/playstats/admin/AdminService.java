package com.playstats.admin;

import java.lang.management.ManagementFactory;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.playstats.admin.AdminDtos.AdminScore;
import com.playstats.admin.AdminDtos.Overview;
import com.playstats.admin.AdminDtos.RemovedScores;
import com.playstats.admin.AdminRepository.RemovedScore;
import com.playstats.common.NotFoundException;
import com.playstats.common.PlayStatsMetrics;
import com.playstats.live.LiveEvent;
import com.playstats.live.LiveUpdates;

@Service
public class AdminService {

	/** Moderation actions get their own logger so they can be filtered or shipped separately. */
	private static final Logger audit = LoggerFactory.getLogger("com.playstats.audit");

	private final AdminRepository adminRepository;
	private final PlayStatsMetrics metrics;
	private final LiveUpdates liveUpdates;
	private final ApplicationEventPublisher events;

	public AdminService(AdminRepository adminRepository, PlayStatsMetrics metrics, LiveUpdates liveUpdates,
			ApplicationEventPublisher events) {
		this.adminRepository = adminRepository;
		this.metrics = metrics;
		this.liveUpdates = liveUpdates;
		this.events = events;
	}

	@Transactional(readOnly = true)
	public Overview overview() {
		AdminRepository.Counts counts = adminRepository.counts();
		return new Overview(counts.players(), counts.scores(), counts.rawEvents(), counts.rolledUpDays(),
				liveUpdates.connections(), Instant.ofEpochMilli(ManagementFactory.getRuntimeMXBean().getStartTime()),
				metrics.totalsByTag(PlayStatsMetrics.SCORES_ACCEPTED, "game"),
				metrics.totalsByTag(PlayStatsMetrics.SCORES_REJECTED, "reason"),
				metrics.totalsByTag(PlayStatsMetrics.RATE_LIMITED, "limiter"));
	}

	@Transactional(readOnly = true)
	public List<AdminScore> recentScores(String game, int limit) {
		return adminRepository.recentScores(game, limit);
	}

	@Transactional
	public void removeScore(long scoreId, AdminIdentity admin) {
		RemovedScore removed = adminRepository.deleteScore(scoreId)
			.orElseThrow(() -> new NotFoundException("Score not found: " + scoreId));
		audit.atInfo()
			.addKeyValue("action", "remove_score")
			.addKeyValue("admin", admin.username())
			.addKeyValue("adminId", admin.id())
			.addKeyValue("scoreId", scoreId)
			.addKeyValue("playerId", removed.playerId())
			.addKeyValue("game", removed.game())
			.addKeyValue("score", removed.score())
			.log("{} removed score {} ({} points in {} by player {})", admin.username(), scoreId, removed.score(),
					removed.game(), removed.playerId());
		events.publishEvent(LiveEvent.leaderboardChanged(removed.game()));
	}

	@Transactional
	public RemovedScores removePlayerScores(long playerId, AdminIdentity admin) {
		if (!adminRepository.playerExists(playerId)) {
			throw new NotFoundException("Player not found: " + playerId);
		}
		List<RemovedScore> removed = adminRepository.deletePlayerScores(playerId);
		audit.atInfo()
			.addKeyValue("action", "remove_player_scores")
			.addKeyValue("admin", admin.username())
			.addKeyValue("adminId", admin.id())
			.addKeyValue("playerId", playerId)
			.addKeyValue("removed", removed.size())
			.log("{} removed all {} scores of player {}", admin.username(), removed.size(), playerId);
		removed.stream().map(RemovedScore::game).distinct()
			.forEach(game -> events.publishEvent(LiveEvent.leaderboardChanged(game)));
		return new RemovedScores(removed.size());
	}

	/** Who performed a moderation action (from the admin's JWT). */
	public record AdminIdentity(long id, String username) {
	}

}
