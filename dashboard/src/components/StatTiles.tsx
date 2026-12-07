import type { Totals } from '../api'
import { formatCount, formatDuration, formatPercent } from '../format'

interface Tile {
  label: string
  value: string
  detail: string
}

export function StatTiles({ totals, retentionDays }: { totals: Totals; retentionDays: number }) {
  const tiles: Tile[] = [
    { label: 'Sessions', value: formatCount(totals.sessions), detail: 'Play sessions started' },
    {
      label: 'Completion rate',
      value: formatPercent(totals.completionRate),
      detail: `${formatCount(totals.finishedSessions)} finished`,
    },
    { label: 'Avg session', value: formatDuration(totals.avgSessionMs), detail: 'Start to finish' },
    totals.uniquePlayers === null
      ? { label: 'Players', value: '–', detail: `Logged-in players, last ${retentionDays} days only` }
      : { label: 'Players', value: formatCount(totals.uniquePlayers), detail: 'Logged-in players' },
  ]

  return (
    <section className="tiles" aria-label="Key numbers">
      {tiles.map((tile) => (
        <div className="card tile" key={tile.label}>
          <p className="tile-label">{tile.label}</p>
          <p className="tile-value">{tile.value}</p>
          <p className="tile-detail">{tile.detail}</p>
        </div>
      ))}
    </section>
  )
}
