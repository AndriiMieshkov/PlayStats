import { useState } from 'react'
import { formatCount, formatDuration, formatPercent } from '../format'
import type { AdminScore } from './adminApi'
import { SUSPICIOUS_PACE } from './labels'

const when = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

/** Recent scores with two-step removal (first click arms the button, second confirms). */
export function ScoresTable({ scores, onRemoveScore, onRemovePlayer }: {
  scores: AdminScore[]
  onRemoveScore: (score: AdminScore) => Promise<void>
  onRemovePlayer: (score: AdminScore) => Promise<void>
}) {
  const [armed, setArmed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function confirmOrArm(key: string, action: () => Promise<void>) {
    if (armed !== key) {
      setArmed(key)
      return
    }
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
      setArmed(null)
    }
  }

  if (scores.length === 0) return <p className="empty">No scores yet.</p>

  return (
    <div className="table-scroll">
      <table className="data-table admin-scores">
        <thead>
          <tr>
            <th>When</th>
            <th>Game</th>
            <th>Player</th>
            <th>Score</th>
            <th>Game time</th>
            <th title="Points per second as a share of the game's limit">Pace</th>
            <th><span className="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {scores.map((s) => {
            const suspicious = s.pace >= SUSPICIOUS_PACE
            const scoreKey = `score-${s.id}`
            const playerKey = `player-${s.playerId}-${s.id}`
            return (
              <tr key={s.id} className={suspicious ? 'flagged' : undefined}>
                <td>{when.format(new Date(s.createdAt))}</td>
                <td>{s.game}</td>
                <td>{s.username}</td>
                <td>{formatCount(s.score)}</td>
                <td>{formatDuration(s.durationMs)}</td>
                <td>
                  {formatPercent(s.pace)}
                  {suspicious && <span className="flag"> · check</span>}
                </td>
                <td className="actions">
                  <button type="button" className={armed === scoreKey ? 'danger armed' : 'danger'} disabled={busy}
                    onClick={() => confirmOrArm(scoreKey, () => onRemoveScore(s))}>
                    {armed === scoreKey ? 'Confirm' : 'Remove'}
                  </button>
                  <button type="button" className={armed === playerKey ? 'danger armed' : 'danger'} disabled={busy}
                    onClick={() => confirmOrArm(playerKey, () => onRemovePlayer(s))}>
                    {armed === playerKey ? `Remove all of ${s.username}?` : 'All by player'}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
