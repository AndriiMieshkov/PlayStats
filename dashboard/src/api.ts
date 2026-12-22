// Typed client for the PlayStats public API (no auth needed for stats and leaderboards).

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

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

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE'
  body?: unknown
  token?: string
  signal?: AbortSignal
}

/** JSON request; errors carry the RFC 9457 `detail` from the API. */
export async function request<T>(path: string, { method = 'GET', body, token, signal }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch(API_URL + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new ApiError(response.status, problem?.detail ?? `Request failed (${response.status})`)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

const get = <T,>(path: string, signal?: AbortSignal) => request<T>(path, { signal })

export const getGames = (signal?: AbortSignal) => get<Game[]>('/api/games', signal)

export const getStats = (game: string, days: number, signal?: AbortSignal) =>
  get<Stats>(`/api/games/${encodeURIComponent(game)}/stats?days=${days}`, signal)

export const getLeaderboard = (game: string, period: Period, signal?: AbortSignal, limit = 10) =>
  get<Leaderboard>(`/api/games/${encodeURIComponent(game)}/leaderboard?period=${period}&limit=${limit}`, signal)

export interface LiveScore {
  username: string
  score: number
}

export interface LiveActivity {
  type: 'start' | 'finish' | 'quit'
}

export interface LiveHandlers {
  score?: (data: LiveScore) => void
  activity?: (data: LiveActivity) => void
  leaderboard?: () => void
}

const LIVE_RETRY_MS = 10_000
const LIVE_OPEN_DELAY_MS = 400

/**
 * Live updates for one game over Server-Sent Events. The browser reconnects by itself after a lost connection, but
 * gives up when the server refuses (429: too many open streams), so that case is retried here. The stream opens
 * after a short delay: clicking quickly through the games must not use up the visitor's streams.
 * onStatus reports whether the stream is currently open. Returns a function that closes it.
 */
export function watchGame(game: string, handlers: LiveHandlers, onStatus: (connected: boolean) => void): () => void {
  if (typeof EventSource === 'undefined') return () => {}
  let source: EventSource | undefined
  let timer = setTimeout(open, LIVE_OPEN_DELAY_MS)

  function open() {
    const stream = new EventSource(`${API_URL}/api/games/${encodeURIComponent(game)}/live`)
    source = stream
    stream.onopen = () => onStatus(true)
    stream.onerror = () => {
      onStatus(false)
      if (stream.readyState === EventSource.CLOSED) timer = setTimeout(open, LIVE_RETRY_MS)
    }
    for (const [name, handler] of Object.entries(handlers)) {
      stream.addEventListener(name, (event) => {
        try {
          handler(JSON.parse((event as MessageEvent<string>).data))
        } catch {
          // ignore malformed events
        }
      })
    }
  }

  return () => {
    clearTimeout(timer)
    source?.close()
  }
}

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
