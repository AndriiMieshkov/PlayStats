import type { DailyPlays, Stats } from './api'

/** Totals over several games. Only counts add up: averages and distinct players can't be combined. */
export function sumTotals(stats: Stats[]): { sessions: number; finished: number; completionRate: number } {
  const sessions = stats.reduce((sum, s) => sum + s.totals.sessions, 0)
  const finished = stats.reduce((sum, s) => sum + s.totals.finishedSessions, 0)
  return { sessions, finished, completionRate: sessions ? finished / sessions : 0 }
}

/** Plays per day of all games together, oldest day first. */
export function sumPlaysPerDay(stats: Stats[]): DailyPlays[] {
  const days = new Map<string, DailyPlays>()
  for (const { playsPerDay } of stats) {
    for (const { date, starts, finishes } of playsPerDay) {
      const day = days.get(date) ?? { date, starts: 0, finishes: 0 }
      days.set(date, { date, starts: day.starts + starts, finishes: day.finishes + finishes })
    }
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
}
