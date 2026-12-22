import { useEffect, useRef, useState } from 'react'
import { getStats, watchGame, type Game, type Stats } from './api'
import { FunnelChart } from './components/FunnelChart'
import { GameArt } from './components/GameArt'
import { LeaderboardTable } from './components/LeaderboardTable'
import { LiveFeed, type FeedItem } from './components/LiveFeed'
import { PlaysChart } from './components/PlaysChart'
import { StatTiles } from './components/StatTiles'
import { gameUrl } from './links'
import { throttle } from './throttle'

const FEED_SIZE = 8
/** Live events trigger reloads at most this often, however many events arrive (bursts or spam). */
const LEADERBOARD_RELOAD_MS = 1000
const STATS_RELOAD_MS = 3000

/** One game's stats, leaderboard and live feed. Mount it with key={game.slug}: each game starts fresh. */
export function GameView({ game, days }: { game: Game; days: number }) {
  const { slug } = game
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Live updates: bumping a version reloads stats / the leaderboard
  const [statsVersion, setStatsVersion] = useState(0)
  const [leaderboardVersion, setLeaderboardVersion] = useState(0)
  const [feed, setFeed] = useState<FeedItem[]>([])
  const [live, setLive] = useState(false)
  const nextFeedId = useRef(0)
  // The response echoes its range, so a mismatch means a newer request is in flight
  const loading = stats !== null && stats.days !== days

  useEffect(() => {
    const reloadStats = throttle(() => setStatsVersion((v) => v + 1), STATS_RELOAD_MS)
    const reloadLeaderboard = throttle(() => setLeaderboardVersion((v) => v + 1), LEADERBOARD_RELOAD_MS)
    const addToFeed = (item: Pick<FeedItem, 'kind' | 'data'>) =>
      setFeed((items) => [{ ...item, id: nextFeedId.current++, at: new Date() } as FeedItem, ...items].slice(0, FEED_SIZE))

    const stop = watchGame(
      slug,
      {
        score: (data) => {
          addToFeed({ kind: 'score', data })
          reloadLeaderboard()
        },
        activity: (data) => {
          addToFeed({ kind: 'activity', data })
          reloadStats()
        },
        leaderboard: reloadLeaderboard,
      },
      setLive,
    )
    return () => {
      stop()
      reloadStats.cancel()
      reloadLeaderboard.cancel()
    }
  }, [slug])

  useEffect(() => {
    // Keep showing the previous numbers (dimmed) while the new range loads
    const controller = new AbortController()
    getStats(slug, days, controller.signal)
      .then((result) => {
        setStats(result)
        setError(null)
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setError(e.message)
      })
    return () => controller.abort()
  }, [slug, days, statsVersion])

  return (
    <main className={loading ? 'content loading' : 'content'} aria-busy={loading}>
      <section className="card game-intro">
        <GameArt slug={slug} />
        <div>
          <h2>{game.name}</h2>
          <p>{game.description}</p>
          <a className="button" href={gameUrl(slug)}>Play it</a>
        </div>
      </section>
      {error && <p className="banner banner-error" role="alert">{error}</p>}
      {stats && (
        <>
          <StatTiles totals={stats.totals} retentionDays={stats.retentionDays} />
          <div className="grid">
            <PlaysChart data={stats.playsPerDay} />
            <FunnelChart data={stats.funnel} />
          </div>
        </>
      )}
      <div className="grid">
        <LeaderboardTable game={slug} refreshKey={leaderboardVersion} />
        <LiveFeed items={feed} connected={live} />
      </div>
    </main>
  )
}
