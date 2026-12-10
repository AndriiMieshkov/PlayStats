// Admin endpoints (ADMIN role). The token is kept in memory only, so it is gone when the tab closes.
import { request } from '../api'

export interface LoginResult {
  token: string
  player: { username: string; role: 'PLAYER' | 'ADMIN' }
}

export interface Overview {
  players: number
  scores: number
  rawEvents: number
  rolledUpDays: number
  liveConnections: number
  serverStartedAt: string
  scoresAccepted: Record<string, number>
  scoresRejected: Record<string, number>
  rateLimited: Record<string, number>
}

export interface AdminScore {
  id: number
  game: string
  playerId: number
  username: string
  score: number
  durationMs: number
  createdAt: string
  /** score rate as a share of the game's limit; 1 = the fastest the server accepts */
  pace: number
}

export const login = (username: string, password: string) =>
  request<LoginResult>('/api/auth/login', { method: 'POST', body: { username, password } })

export const getOverview = (token: string) => request<Overview>('/api/admin/overview', { token })

export const getRecentScores = (token: string, game: string | null) =>
  request<AdminScore[]>(`/api/admin/scores?limit=50${game ? `&game=${encodeURIComponent(game)}` : ''}`, { token })

export const removeScore = (token: string, id: number) =>
  request<void>(`/api/admin/scores/${id}`, { method: 'DELETE', token })

export const removePlayerScores = (token: string, playerId: number) =>
  request<{ removed: number }>(`/api/admin/players/${playerId}/scores`, { method: 'DELETE', token })
