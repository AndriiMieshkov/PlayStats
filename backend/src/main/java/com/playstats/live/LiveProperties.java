package com.playstats.live;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Limits for live-update streams. Each open stream holds a connection, so they are capped in total and per IP.
 *
 * @param timeout a stream is closed after this long; browsers' EventSource reconnects on its own
 * @param heartbeat interval of keep-alive comments, below proxies' idle timeouts (Cloudflare: 100 s)
 */
@ConfigurationProperties(prefix = "playstats.live")
public record LiveProperties(int maxConnections, int maxConnectionsPerIp, Duration timeout, Duration heartbeat) {
}
