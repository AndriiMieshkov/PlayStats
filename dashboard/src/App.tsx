import { useEffect, useRef, useState } from 'react'
import { getGames, getStats, wakeServer, watchGame, type Game, type Stats } from './api'
import { FunnelChart } from './components/FunnelChart'
import { LeaderboardTable } from './components/LeaderboardTable'
import { LiveFeed, type FeedItem } from './components/LiveFeed'
import { PlaysChart } from './components/PlaysChart'
import { StatTiles } from './components/StatTiles'
import { ThemeContext, useThemeState, type ThemeChoice } from './theme'
import { throttle } from './throttle'

const RANGES = [7, 30, 90, 365] as const
type Range = (typeof RANGES)[number]
type ServerState = 'connecting' | 'waking' | 'up' | 'down'

const FEED_SIZE = 8
/** Live events trigger reloads at most this often, however many events arrive (bursts or spam). */
const LEADERBOARD_RELOAD_MS = 1000
const STATS_RELOAD_MS = 3000

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Auto' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** Selected game and range live in the URL so a view can be shared. */
function readUrlState(): { game: string | null; days: Range } {
  const params = new URLSearchParams(window.location.search)
  const days = Number(params.get('days'))
  return { game: params.get('game'), days: (RANGES as readonly number[]).includes(days) ? (days as Range) : 30 }
}

export default function App() {
  const theme = useThemeState()
  const [server, setServer] = useState<ServerState>('connecting')
  const [games, setGames] = useState<Game[]>([])
  const [game, setGame] = useState<string | null>(() => readUrlState().game)
  const [days, setDays] = useState<Range>(() => readUrlState().days)
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Live updates: bumping a version reloads stats / the leaderboard
  const [statsVersion, setStatsVersion] = useState(0)
  const [leaderboardVersion, setLeaderboardVersion] = useState(0)
  const [feed, setFeed] = useState<FeedItem[]>([])
  const [live, setLive] = useState(false)
  const nextFeedId = useRef(0)
  // The response echoes its game and range, so a mismatch means a newer request is in flight
  const loading = stats !== null && (stats.game !== game || stats.days !== days)

  useEffect(() => {
    wakeServer(() => setServer('waking')).then(async (up) => {
      setServer(up ? 'up' : 'down')
      if (!up) return
      try {
        const list = await getGames()
        setGames(list)
        setGame((current) => (current && list.some((g) => g.slug === current) ? current : list[0]?.slug ?? null))
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }, [])

  useEffect(() => {
    if (!game || server !== 'up') return
    const reloadStats = throttle(() => setStatsVersion((v) => v + 1), STATS_RELOAD_MS)
    const reloadLeaderboard = throttle(() => setLeaderboardVersion((v) => v + 1), LEADERBOARD_RELOAD_MS)
    const addToFeed = (item: Pick<FeedItem, 'kind' | 'data'>) =>
      setFeed((items) => [{ ...item, game, id: nextFeedId.current++, at: new Date() } as FeedItem, ...items].slice(0, FEED_SIZE))

    const stop = watchGame(
      game,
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
      setLive(false)
    }
  }, [game, server])

  useEffect(() => {
    if (!game) return
    const params = new URLSearchParams({ game, days: String(days) })
    window.history.replaceState(null, '', `?${params}`)

    // Keep showing the previous numbers (dimmed) while the new range loads
    const controller = new AbortController()
    getStats(game, days, controller.signal)
      .then((result) => {
        setStats(result)
        setError(null)
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setError(e.message)
      })
    return () => controller.abort()
  }, [game, days, statsVersion])

  return (
    <ThemeContext.Provider value={theme.resolved}>
      <div className="page">
        <header className="topbar">
          <div>
            <h1><img src="/favicon.svg" alt="" width="28" height="28" />PlayStats</h1>
            <p className="subtitle">Gameplay analytics for the PlayStats arcade</p>
          </div>
          <div className="segmented" role="group" aria-label="Color theme">
            {THEMES.map((t) => (
              <button key={t.value} type="button" aria-pressed={theme.choice === t.value} onClick={() => theme.setChoice(t.value)}>
                {t.label}
              </button>
            ))}
          </div>
        </header>

        {server === 'waking' && (
          <p className="banner" role="status">
            Waking the server… Free hosting sleeps when idle, so this can take up to a minute.
          </p>
        )}
        {server === 'down' && (
          <p className="banner banner-error" role="alert">
            The API is unavailable right now. Try again in a minute.
          </p>
        )}

        <div className="filters" role="group" aria-label="Filters">
          <div className="segmented" role="group" aria-label="Date range (last)">
            {RANGES.map((range) => (
              <button key={range} type="button" aria-pressed={days === range} onClick={() => setDays(range)}>
                {range === 365 ? '1 year' : `${range} days`}
              </button>
            ))}
          </div>
          <label className="select">
            <span>Game</span>
            <select value={game ?? ''} onChange={(e) => setGame(e.target.value)} disabled={!games.length}>
              {games.map((g) => (
                <option key={g.slug} value={g.slug}>{g.name}</option>
              ))}
            </select>
          </label>
        </div>

        {error && <p className="banner banner-error" role="alert">{error}</p>}

        {stats && game && (
          <main className={loading ? 'content loading' : 'content'} aria-busy={loading}>
            <StatTiles totals={stats.totals} retentionDays={stats.retentionDays} />
            <div className="grid">
              <PlaysChart data={stats.playsPerDay} />
              <FunnelChart data={stats.funnel} />
            </div>
            <div className="grid">
              <LeaderboardTable game={game} refreshKey={leaderboardVersion} />
              <LiveFeed items={feed.filter((item) => item.game === game)} connected={live} />
            </div>
          </main>
        )}

        <footer className="footer">
          Data from the PlayStats API · <a href={`${import.meta.env.VITE_API_URL ?? 'http://localhost:8080'}/swagger-ui.html`}>API docs</a>
        </footer>
      </div>
    </ThemeContext.Provider>
  )
}
