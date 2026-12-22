import { useEffect, useState } from 'react'
import { getLeaderboard, getStats, type Game, type LeaderboardEntry, type Stats } from './api'
import { GameArt } from './components/GameArt'
import { PlaysChart } from './components/PlaysChart'
import { Sparkline } from './components/Sparkline'
import { Tiles } from './components/StatTiles'
import { formatCount, formatDuration, formatPercent } from './format'
import { sumPlaysPerDay, sumTotals } from './summary'
import { useChartPalette } from './theme'

interface GameSummary {
  game: Game
  stats: Stats
  best: LeaderboardEntry | null
}

interface Props {
  games: Game[]
  days: number
  hrefFor: (slug: string) => string
  onOpen: (slug: string) => void
}

/** All games side by side: the first thing a visitor sees. */
export function Overview({ games, days, hrefFor, onOpen }: Props) {
  const [loaded, setLoaded] = useState<{ days: number; summaries: GameSummary[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    Promise.all(
      games.map(async (game) => {
        const [stats, board] = await Promise.all([
          getStats(game.slug, days, signal),
          getLeaderboard(game.slug, 'all', signal, 1),
        ])
        return { game, stats, best: board.entries[0] ?? null }
      }),
    )
      .then((summaries) => {
        summaries.sort((a, b) => b.stats.totals.sessions - a.stats.totals.sessions)
        setLoaded({ days, summaries })
        setError(null)
      })
      .catch((e: Error) => {
        if (!signal.aborted) setError(e.message)
      })
    return () => controller.abort()
  }, [games, days])

  if (error) return <p className="banner banner-error" role="alert">{error}</p>
  if (!loaded) return <p className="empty" role="status">Loading the numbers…</p>

  const { summaries } = loaded
  const stats = summaries.map((s) => s.stats)
  const totals = sumTotals(stats)
  const top = summaries[0]
  const loading = loaded.days !== days

  return (
    <main className={loading ? 'content loading' : 'content'} aria-busy={loading}>
      <Tiles
        tiles={[
          { label: 'Sessions', value: formatCount(totals.sessions), detail: 'In all games' },
          { label: 'Completion rate', value: formatPercent(totals.completionRate), detail: `${formatCount(totals.finished)} finished` },
          { label: 'Games', value: String(games.length), detail: 'Built for this arcade' },
          {
            label: 'Most played',
            value: top?.stats.totals.sessions ? top.game.name : '–',
            detail: top?.stats.totals.sessions ? `${formatCount(top.stats.totals.sessions)} sessions` : 'No sessions yet',
            isText: true,
          },
        ]}
      />
      <div className="grid">
        <PlaysChart data={sumPlaysPerDay(stats)} subtitle="All games together, by UTC day" />
        <SessionsByGame summaries={summaries} />
      </div>
      <section aria-labelledby="games-title">
        <h2 id="games-title" className="section-title">The games</h2>
        <ul className="game-list">
          {summaries.map(({ game, stats: s, best }) => (
            <li key={game.slug}>
              <a
                className="card game-card"
                href={hrefFor(game.slug)}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return // let the browser open a new tab
                  event.preventDefault()
                  onOpen(game.slug)
                }}
              >
                <GameArt slug={game.slug} />
                <div className="game-card-body">
                  <h3>{game.name}</h3>
                  <Sparkline data={s.playsPerDay} />
                  <dl>
                    <div><dt>Sessions</dt><dd>{formatCount(s.totals.sessions)}</dd></div>
                    <div><dt>Finished</dt><dd>{s.totals.sessions ? formatPercent(s.totals.completionRate) : '–'}</dd></div>
                    <div><dt>Avg session</dt><dd>{formatDuration(s.totals.avgSessionMs)}</dd></div>
                  </dl>
                  <p className="game-best">
                    {best ? <>Best <strong>{formatCount(best.score)}</strong> by {best.username}</> : 'No scores yet'}
                  </p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

/** Ranked bars, one colour: the length says it all, and every bar carries its number. */
function SessionsByGame({ summaries }: { summaries: GameSummary[] }) {
  const palette = useChartPalette()
  const max = Math.max(1, ...summaries.map((s) => s.stats.totals.sessions))
  return (
    <section className="card">
      <header className="card-header">
        <div>
          <h2>Sessions by game</h2>
          <p className="subtitle">Started in this period</p>
        </div>
      </header>
      <ul className="bars">
        {summaries.map(({ game, stats }) => (
          <li key={game.slug} title={`${game.name}: ${formatCount(stats.totals.sessions)} sessions, ${formatPercent(stats.totals.completionRate)} finished`}>
            <span className="bar-name">{game.name}</span>
            <span className="bar-value">{formatCount(stats.totals.sessions)}</span>
            <span className="bar-track">
              <span className="bar" style={{ width: `${(stats.totals.sessions / max) * 100}%`, background: palette.series1 }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
