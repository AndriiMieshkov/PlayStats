import { describe, expect, it } from 'vitest'
import type { Stats } from './api'
import { sumPlaysPerDay, sumTotals } from './summary'

const stats = (sessions: number, finishedSessions: number, playsPerDay: Stats['playsPerDay']): Stats => ({
  game: 'g', days: 7, since: '', retentionDays: 90, funnel: [], playsPerDay,
  totals: { sessions, finishedSessions, completionRate: 0, avgSessionMs: null, uniquePlayers: null },
})

describe('overview sums', () => {
  const a = stats(10, 5, [{ date: '2026-12-02', starts: 4, finishes: 2 }, { date: '2026-12-01', starts: 6, finishes: 3 }])
  const b = stats(30, 25, [{ date: '2026-12-02', starts: 30, finishes: 25 }])

  it('weighs the completion rate by sessions', () => {
    expect(sumTotals([a, b])).toEqual({ sessions: 40, finished: 30, completionRate: 0.75 })
  })

  it('has no completion rate problem without sessions', () => {
    expect(sumTotals([]).completionRate).toBe(0)
  })

  it('adds the same days and sorts them', () => {
    expect(sumPlaysPerDay([a, b])).toEqual([
      { date: '2026-12-01', starts: 6, finishes: 3 },
      { date: '2026-12-02', starts: 34, finishes: 27 },
    ])
  })
})
