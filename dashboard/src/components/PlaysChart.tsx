import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type LabelProps } from 'recharts'
import type { DailyPlays } from '../api'
import { formatCount, formatDay } from '../format'
import { useChartPalette } from '../theme'

const CHART_HEIGHT = 240
const PLOT_HEIGHT = CHART_HEIGHT - 40 // minus the x-axis band
const MIN_LABEL_GAP_PX = 14

interface TooltipProps {
  active?: boolean
  label?: string
  payload?: { dataKey: string; value: number; color: string }[]
}

function PlaysTooltip({ active, label, payload }: TooltipProps) {
  if (!active || !payload?.length || !label) return null
  return (
    <div className="tooltip">
      <p className="tooltip-title">{formatDay(label)}</p>
      {payload.map((row) => (
        <p className="tooltip-row" key={row.dataKey}>
          <span className="line-key" style={{ background: row.color }} />
          <strong>{formatCount(row.value)}</strong>
          <span>{row.dataKey === 'starts' ? 'Started' : 'Finished'}</span>
        </p>
      ))}
    </div>
  )
}

export function PlaysChart({ data, subtitle = 'Sessions started and finished, by UTC day' }: { data: DailyPlays[]; subtitle?: string }) {
  const palette = useChartPalette()
  const [showTable, setShowTable] = useState(false)

  const series = [
    { key: 'starts', name: 'Started', color: palette.series1 },
    { key: 'finishes', name: 'Finished', color: palette.series2 },
  ] as const

  // End labels only when the two line ends are far enough apart not to collide
  const last = data[data.length - 1]
  const maxValue = Math.max(1, ...data.flatMap((d) => [d.starts, d.finishes]))
  const endGapPx = last ? (Math.abs(last.starts - last.finishes) / maxValue) * PLOT_HEIGHT : 0
  const showEndLabels = endGapPx >= MIN_LABEL_GAP_PX

  const endLabel = (name: string) =>
    function EndLabel(props: LabelProps & { index?: number }) {
      if (!showEndLabels || props.index !== data.length - 1) return null
      return (
        <text x={Number(props.x) + 8} y={Number(props.y)} dy={4} fill={palette.label} fontSize={12}>
          {name} {props.value}
        </text>
      )
    }

  return (
    <section className="card chart-card">
      <header className="card-header">
        <div>
          <h2>Plays per day</h2>
          <p className="subtitle">{subtitle}</p>
        </div>
        <button type="button" className="link-button" onClick={() => setShowTable((v) => !v)}>
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </header>

      <ul className="legend" aria-label="Legend">
        {series.map((s) => (
          <li key={s.key}>
            <span className="line-key" style={{ background: s.color }} />
            {s.name}
          </li>
        ))}
      </ul>

      {showTable ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Date</th><th>Started</th><th>Finished</th></tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.date}>
                  <td>{formatDay(d.date)}</td>
                  <td>{formatCount(d.starts)}</td>
                  <td>{formatCount(d.finishes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <LineChart data={data} margin={{ top: 8, right: showEndLabels ? 88 : 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={palette.grid} />
            <XAxis
              dataKey="date"
              tickFormatter={formatDay}
              stroke={palette.axis}
              tick={{ fill: palette.muted, fontSize: 12 }}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={formatCount}
              axisLine={false}
              tickLine={false}
              tick={{ fill: palette.muted, fontSize: 12 }}
              width={40}
            />
            <Tooltip content={<PlaysTooltip />} cursor={{ stroke: palette.axis, strokeWidth: 1 }} />
            {series.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.name}
                type="linear"
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={false}
                activeDot={{ r: 4, fill: s.color, stroke: palette.surface, strokeWidth: 2 }}
                label={endLabel(s.name)}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </section>
  )
}
