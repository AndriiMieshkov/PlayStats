// Display formatting. Kept pure so it can be unit-tested.

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const grouped = new Intl.NumberFormat('en')

/** 1,284 · 12.9K · 4.2M */
export function formatCount(value: number): string {
  return value < 10_000 ? grouped.format(value) : compact.format(value)
}

/** 0.727 → "72.7%", whole numbers without decimals ("60%"). */
export function formatPercent(ratio: number): string {
  const percent = Math.round(ratio * 1000) / 10
  return `${percent}%`
}

/** 2735 → "2.7s", 125000 → "2m 5s", null → "–" */
export function formatDuration(ms: number | null): string {
  if (ms === null) return '–'
  if (ms < 60_000) return `${Math.round(ms / 100) / 10}s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = Math.round((ms % 60_000) / 1000)
  return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`
}

/** "2026-12-06" → "Dec 6" (dates are UTC days). */
export function formatDay(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

/**
 * Ramp index for an ordered funnel stage: spreads `count` stages over `rampSize` steps so the
 * first stage gets step 0 and the last gets the final step.
 */
export function rampIndex(position: number, count: number, rampSize: number): number {
  if (count <= 1) return 0
  return Math.round((position / (count - 1)) * (rampSize - 1))
}
