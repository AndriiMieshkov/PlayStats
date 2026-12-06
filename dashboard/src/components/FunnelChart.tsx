import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { FunnelStage } from '../api'
import { formatCount, formatPercent, rampIndex } from '../format'
import { useChartPalette } from '../theme'

const ROW_HEIGHT = 30
const BAR_SIZE = 18

const stageLabel = (stage: string) => stage.charAt(0).toUpperCase() + stage.slice(1)

interface TooltipProps {
  active?: boolean
  payload?: { payload: FunnelStage; color?: string }[]
}

function FunnelTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null
  const stage = payload[0].payload
  return (
    <div className="tooltip">
      <p className="tooltip-title">{stageLabel(stage.stage)}</p>
      <p className="tooltip-row">
        <strong>{formatCount(stage.sessions)}</strong>
        <span>sessions · {formatPercent(stage.rate)} of starts</span>
      </p>
    </div>
  )
}

/** Drop-off funnel: how many sessions reached each stage. Stages are ordered, so they use one-hue ramp steps. */
export function FunnelChart({ data }: { data: FunnelStage[] }) {
  const palette = useChartPalette()
  const rows = data.map((d) => ({
    ...d,
    label: stageLabel(d.stage),
    barLabel: `${formatCount(d.sessions)} · ${formatPercent(d.rate)}`,
  }))

  return (
    <section className="card chart-card">
      <header className="card-header">
        <div>
          <h2>Drop-off funnel</h2>
          <p className="subtitle">Sessions that reached each stage (step = level reached)</p>
        </div>
      </header>

      {data[0]?.sessions ? (
        <ResponsiveContainer width="100%" height={rows.length * ROW_HEIGHT + 8}>
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 96, bottom: 4, left: 0 }} barCategoryGap={4}>
            <XAxis type="number" hide domain={[0, 'dataMax']} />
            <YAxis
              type="category"
              dataKey="label"
              width={64}
              axisLine={{ stroke: palette.axis }}
              tickLine={false}
              tick={{ fill: palette.muted, fontSize: 12 }}
            />
            <Tooltip content={<FunnelTooltip />} cursor={{ fill: palette.grid, opacity: 0.5 }} />
            <Bar dataKey="sessions" barSize={BAR_SIZE} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {rows.map((row, i) => (
                <Cell key={row.stage} fill={palette.funnel[rampIndex(i, rows.length, palette.funnel.length)]} />
              ))}
              <LabelList dataKey="barLabel" position="right" fill={palette.label} fontSize={12} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty">No sessions in this period.</p>
      )}
    </section>
  )
}
