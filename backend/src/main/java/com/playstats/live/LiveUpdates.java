package com.playstats.live;

import java.io.IOException;
import java.time.Duration;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.springframework.beans.factory.DisposableBean;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.playstats.common.RateLimitExceededException;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;

/**
 * Server-Sent Events hub: keeps the open streams per game and pushes {@link LiveEvent}s to them.
 * <p>
 * Events are sent from one background thread, after the transaction that produced them commits, so a slow
 * viewer never delays a score submission and nobody hears about data that was rolled back. One instance keeps
 * its own subscribers; running several instances would need a shared channel (e.g. Postgres LISTEN/NOTIFY).
 */
@Component
public class LiveUpdates implements DisposableBean {

	private record Subscriber(String game, String clientIp, SseEmitter emitter) {
	}

	private final Set<Subscriber> subscribers = ConcurrentHashMap.newKeySet();
	private final ExecutorService sender = Executors.newSingleThreadExecutor(
			Thread.ofPlatform().name("live-updates").daemon().factory());
	private final LiveProperties properties;

	public LiveUpdates(LiveProperties properties, MeterRegistry registry) {
		this.properties = properties;
		Gauge.builder("playstats.live.connections", subscribers, Set::size).register(registry);
	}

	/** Opens a stream for one game. Throws 429 when the server or this IP has too many open streams. */
	public synchronized SseEmitter subscribe(String game, String clientIp) {
		long fromIp = subscribers.stream().filter(s -> s.clientIp().equals(clientIp)).count();
		if (subscribers.size() >= properties.maxConnections() || fromIp >= properties.maxConnectionsPerIp()) {
			throw new RateLimitExceededException("live", "Too many open live streams, try again later",
					Duration.ofMinutes(1));
		}
		SseEmitter emitter = new SseEmitter(properties.timeout().toMillis());
		Subscriber subscriber = new Subscriber(game, clientIp, emitter);
		emitter.onCompletion(() -> subscribers.remove(subscriber));
		emitter.onTimeout(() -> subscribers.remove(subscriber));
		emitter.onError(error -> subscribers.remove(subscriber));
		subscribers.add(subscriber);
		send(subscriber, SseEmitter.event().reconnectTime(5000).comment("connected"));
		return emitter;
	}

	public int connections() {
		return subscribers.size();
	}

	@TransactionalEventListener(fallbackExecution = true)
	public void publish(LiveEvent event) {
		sender.execute(() -> subscribers.stream()
			.filter(s -> s.game().equals(event.game()))
			.forEach(s -> send(s, SseEmitter.event().name(event.name()).data(event.data()))));
	}

	/** Keep-alive comment so proxies don't close idle streams. */
	@Scheduled(fixedDelayString = "${playstats.live.heartbeat:PT25S}")
	void heartbeat() {
		sender.execute(() -> subscribers.forEach(s -> send(s, SseEmitter.event().comment("ping"))));
	}

	private void send(Subscriber subscriber, SseEmitter.SseEventBuilder event) {
		try {
			subscriber.emitter().send(event);
		}
		catch (IOException | IllegalStateException ex) {
			// The viewer left (closed tab, lost network) or the stream already ended
			subscribers.remove(subscriber);
		}
	}

	@Override
	public void destroy() {
		sender.shutdownNow();
		subscribers.forEach(s -> s.emitter().complete());
	}

}
