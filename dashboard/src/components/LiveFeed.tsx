import type { LiveActivity, LiveScore } from '../api'
import { formatCount } from '../format'

export type FeedItem = { id: number; at: Date; game: string } & (
  | { kind: 'score'; data: LiveScore }
  | { kind: 'activity'; data: LiveActivity }
)

const ACTIVITY_TEXT: Record<LiveActivity['type'], string> = {
  start: 'A game started',
  finish: 'A game finished',
  quit: 'A player left mid-game',
}

const time = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

/** What players are doing right now, pushed by the API over Server-Sent Events. */
export function LiveFeed({ items, connected }: { items: FeedItem[]; connected: boolean }) {
  return (
    <section className="card">
      <header className="card-header">
        <h2>Live activity</h2>
        <span className={connected ? 'live-status on' : 'live-status'} role="status">
          {connected ? 'Live' : 'Connecting…'}
        </span>
      </header>
      {items.length === 0 ? (
        <p className="empty">Waiting for players. Play a game in another tab and watch it appear here.</p>
      ) : (
        <ol className="feed" aria-live="polite">
          {items.map((item) => (
            <li key={item.id}>
              <time dateTime={item.at.toISOString()}>{time.format(item.at)}</time>
              {item.kind === 'score' ? (
                <span>
                  <strong>{item.data.username}</strong> scored {formatCount(item.data.score)}
                </span>
              ) : (
                <span>{ACTIVITY_TEXT[item.data.type]}</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
