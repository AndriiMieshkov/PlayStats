import { useEffect, useState } from 'react'
import { getLeaderboard, type Leaderboard, type Period } from '../api'
import { formatCount } from '../format'

const PERIODS: { value: Period; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: 'week', label: 'This week' },
]

/** @param refreshKey changes when a live update says the leaderboard changed */
export function LeaderboardTable({ game, refreshKey = 0 }: { game: string; refreshKey?: number }) {
  const [period, setPeriod] = useState<Period>('all')
  const [board, setBoard] = useState<Leaderboard | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getLeaderboard(game, period, controller.signal)
      .then((result) => {
        setBoard(result)
        setError(null)
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setError(e.message)
      })
    return () => controller.abort()
  }, [game, period, refreshKey])

  return (
    <section className="card">
      <header className="card-header">
        <h2>Leaderboard</h2>
        <div className="segmented" role="group" aria-label="Leaderboard period">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={period === p.value}
              onClick={() => setPeriod(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </header>

      {error && <p className="empty">{error}</p>}
      {!error && board && board.entries.length === 0 && <p className="empty">No scores yet.</p>}
      {!error && board && board.entries.length > 0 && (
        <table className="data-table leaderboard">
          <thead>
            <tr><th>#</th><th>Player</th><th>Score</th></tr>
          </thead>
          <tbody>
            {board.entries.map((e) => (
              <tr key={e.username}>
                <td>{e.rank}</td>
                <td>{e.username}</td>
                <td>{formatCount(e.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
