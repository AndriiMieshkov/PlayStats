import type { DailyPlays } from '../api'
import { useChartPalette } from '../theme'

const W = 160
const H = 32

/** The shape of plays per day, without axes; the numbers are beside it and in the game's own chart. */
export function Sparkline({ data }: { data: DailyPlays[] }) {
  const palette = useChartPalette()
  const max = Math.max(1, ...data.map((d) => d.starts))
  const step = W / Math.max(1, data.length - 1)
  const points = data.map((d, i) => `${(i * step).toFixed(1)},${(H - 2 - (d.starts / max) * (H - 4)).toFixed(1)}`)
  return (
    <svg className="sparkline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points.join(' ')} fill="none" stroke={palette.series1} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
