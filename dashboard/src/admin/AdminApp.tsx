import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, getGames, type Game } from '../api'
import { formatCount } from '../format'
import { useThemeState } from '../theme'
import {
  getOverview, getRecentScores, login, removePlayerScores, removeScore, type AdminScore, type Overview,
} from './adminApi'
import { CounterTable } from './CounterTable'
import { RATE_LIMITERS, REJECTION_REASONS } from './labels'
import { ScoresTable } from './ScoresTable'

interface Session {
  token: string
  username: string
}

const since = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

/** Moderation and monitoring for admins: /admin. */
export default function AdminApp() {
  useThemeState() // applies the theme chosen on the dashboard
  const [session, setSession] = useState<Session | null>(null)

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <h1><img src="/favicon.svg" alt="" width="28" height="28" />PlayStats</h1>
          <p className="subtitle">Admin · moderation and server metrics</p>
        </div>
        <nav className="topbar-links">
          <a href="/">Dashboard</a>
          {session && (
            <button type="button" className="link-button" onClick={() => setSession(null)}>
              Log out {session.username}
            </button>
          )}
        </nav>
      </header>
      <main>
        {session ? <AdminPanel session={session} onExpired={() => setSession(null)} /> : <LoginForm onLogin={setSession} />}
      </main>
    </div>
  )
}

function LoginForm({ onLogin }: { onLogin: (session: Session) => void }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const result = await login(String(form.get('username')), String(form.get('password')))
      if (result.player.role !== 'ADMIN') {
        setError('This account is not an admin.')
        return
      }
      onLogin({ token: result.token, username: result.player.username })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card login" onSubmit={submit}>
      <h2 className="card-title">Admin login</h2>
      <label>
        Username
        <input name="username" autoComplete="username" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      <p className="hint">The session lives in this tab only and ends when you close or reload it.</p>
    </form>
  )
}

function AdminPanel({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [overview, setOverview] = useState<Overview | null>(null)
  const [scores, setScores] = useState<AdminScore[]>([])
  const [games, setGames] = useState<Game[]>([])
  const [game, setGame] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const fail = useCallback((e: unknown) => {
    // An expired token (or a role removed since login) sends the admin back to the login form
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) onExpired()
    else setError((e as Error).message)
  }, [onExpired])

  const fetchData = useCallback(
    () => Promise.all([getOverview(session.token), getRecentScores(session.token, game)]),
    [session.token, game],
  )
  const show = ([o, s]: [Overview, AdminScore[]]) => {
    setOverview(o)
    setScores(s)
    setError(null)
  }
  const load = () => fetchData().then(show).catch(fail)

  useEffect(() => {
    getGames().then(setGames).catch(fail)
  }, [fail])

  useEffect(() => {
    let current = true
    fetchData()
      .then((data) => {
        if (current) show(data) // ignore a response for a filter that has since changed
      })
      .catch(fail)
    return () => {
      current = false
    }
  }, [fetchData, fail])

  async function act(action: () => Promise<string>) {
    try {
      setNotice(await action())
      await load()
    } catch (e) {
      fail(e)
    }
  }

  const tiles = overview && [
    { label: 'Players', value: formatCount(overview.players) },
    { label: 'Scores', value: formatCount(overview.scores) },
    { label: 'Raw events', value: formatCount(overview.rawEvents), detail: `${formatCount(overview.rolledUpDays)} days rolled up` },
    { label: 'Live viewers', value: formatCount(overview.liveConnections), detail: 'Open live-update streams' },
  ]

  return (
    <div className="content">
      {error && <p className="banner banner-error" role="alert">{error}</p>}
      {notice && <p className="banner banner-ok" role="status">{notice}</p>}

      {tiles && (
        <section className="tiles" aria-label="Totals">
          {tiles.map((t) => (
            <div className="card tile" key={t.label}>
              <p className="tile-label">{t.label}</p>
              <p className="tile-value">{t.value}</p>
              {t.detail && <p className="tile-detail">{t.detail}</p>}
            </div>
          ))}
        </section>
      )}

      {overview && (
        <>
          <p className="section-note">
            Counters since the server started ({since.format(new Date(overview.serverStartedAt))}). Long-term metrics:
            {' '}<code>/actuator/prometheus</code>.
          </p>
          <div className="grid-3">
            <CounterTable title="Accepted scores" counts={overview.scoresAccepted} empty="None since start." />
            <CounterTable title="Rejected scores" counts={overview.scoresRejected} labels={REJECTION_REASONS}
              empty="No rejected scores." />
            <CounterTable title="Rate-limit hits" counts={overview.rateLimited} labels={RATE_LIMITERS}
              empty="No limits hit." />
          </div>
        </>
      )}

      <section className="card">
        <header className="card-header">
          <h2>Recent scores</h2>
          <div className="filters-inline">
            <label className="select">
              <span>Game</span>
              <select value={game ?? ''} onChange={(e) => setGame(e.target.value || null)}>
                <option value="">All games</option>
                {games.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
              </select>
            </label>
            <button type="button" className="link-button" onClick={load}>Refresh</button>
          </div>
        </header>
        <ScoresTable
          scores={scores}
          onRemoveScore={(s) => act(async () => {
            await removeScore(session.token, s.id)
            return `Removed ${s.username}'s score of ${formatCount(s.score)} in ${s.game}.`
          })}
          onRemovePlayer={(s) => act(async () => {
            const { removed } = await removePlayerScores(session.token, s.playerId)
            return `Removed ${removed} scores of ${s.username}.`
          })}
        />
      </section>
    </div>
  )
}
