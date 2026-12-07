// Typed client for the PlayStats public API (no auth needed for stats and leaderboards).

const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export interface Game {
  slug: string
  name: string
  description: string
  maxScore: number
}

export interface Totals {
  sessions: number
  finishedSessions: number
  completionRate: number // 0–1
  avgSessionMs: number | null
  /** null when the range includes rolled-up days (distinct counts can't be summed across days) */
  uniquePlayers: number | null
}

export interface DailyPlays {
  date: string // yyyy-mm-dd (UTC)
  starts: number
  finishes: number
}

export interface FunnelStage {
  stage: string
  sessions: number
  rate: number // share of started sessions, 0–1
}

export interface Stats {
  game: string
  days: number
  since: string
  retentionDays: number // days of raw events kept; older days come from daily rollups
  totals: Totals
  playsPerDay: DailyPlays[]
  funnel: FunnelStage[]
}

export type Period = 'all' | 'week'

export interface LeaderboardEntry {
  rank: number
  username: string
  score: number
  achievedAt: string
}

export interface Leaderboard {
  game: string
  period: Period
  since: string | null
  entries: LeaderboardEntry[]
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(API_URL + path, { signal })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new Error(problem?.detail ?? `Request failed (${response.status})`)
  }
  return response.json() as Promise<T>
}

export const getGames = (signal?: AbortSignal) => get<Game[]>('/api/games', signal)

export const getStats = (game: string, days: number, signal?: AbortSignal) =>
  get<Stats>(`/api/games/${encodeURIComponent(game)}/stats?days=${days}`, signal)

export const getLeaderboard = (game: string, period: Period, signal?: AbortSignal) =>
  get<Leaderboard>(`/api/games/${encodeURIComponent(game)}/leaderboard?period=${period}&limit=10`, signal)

/**
 * Pings /api/health until the server answers. Free hosting sleeps when idle, so the first request
 * can take up to a minute; onWaiting fires once if it doesn't answer quickly.
 */
export async function wakeServer(onWaiting: () => void, timeoutMs = 90_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  let notified = false
  const notify = () => {
    if (!notified) onWaiting()
    notified = true
  }
  const timer = setTimeout(notify, 1500)
  try {
    while (Date.now() < deadline) {
      try {
        await get('/api/health')
        return true
      } catch {
        notify()
        await new Promise((resolve) => setTimeout(resolve, 3000))
      }
    }
    return false
  } finally {
    clearTimeout(timer)
  }
}
