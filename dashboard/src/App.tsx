import { lazy, Suspense, useEffect, useState } from 'react'
import { API_URL, getGames, wakeServer, type Game } from './api'
import { ARCADE_URL, REPO_URL } from './links'
import { ThemeContext, useThemeState, type ThemeChoice } from './theme'

// The charts are most of the code: load them after the page itself is on screen
const GameView = lazy(() => import('./GameView').then((m) => ({ default: m.GameView })))
const Overview = lazy(() => import('./Overview').then((m) => ({ default: m.Overview })))

const RANGES = [7, 30, 90, 365] as const
type Range = (typeof RANGES)[number]
type ServerState = 'connecting' | 'waking' | 'up' | 'down'

/** What is on screen: one game, or all of them (null). */
interface View {
  game: string | null
  days: Range
}

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Auto' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** The view lives in the URL so it can be shared and the back button works. */
function readView(): View {
  const params = new URLSearchParams(window.location.search)
  const days = Number(params.get('days'))
  return { game: params.get('game'), days: (RANGES as readonly number[]).includes(days) ? (days as Range) : 30 }
}

function viewUrl({ game, days }: View): string {
  const params = new URLSearchParams()
  if (game) params.set('game', game)
  params.set('days', String(days))
  return `/?${params}`
}

export default function App() {
  const theme = useThemeState()
  const [server, setServer] = useState<ServerState>('connecting')
  const [games, setGames] = useState<Game[]>([])
  const [view, setView] = useState<View>(readView)
  const [error, setError] = useState<string | null>(null)
  const game = games.find((g) => g.slug === view.game) // an unknown game in the URL shows the overview

  useEffect(() => {
    wakeServer(() => setServer('waking')).then(async (up) => {
      setServer(up ? 'up' : 'down')
      if (!up) return
      try {
        setGames(await getGames())
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }, [])

  useEffect(() => {
    const onBack = () => setView(readView())
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  function open(change: Partial<View>) {
    const next = { ...view, ...change }
    if (viewUrl(next) === viewUrl(view)) return
    window.history.pushState(null, '', viewUrl(next))
    setView(next)
    if ('game' in change) window.scrollTo(0, 0)
  }

  return (
    <ThemeContext.Provider value={theme.resolved}>
      <header className="masthead">
        <div className="masthead-inner">
          <div>
            <h1><img src="/favicon.svg" alt="" width="32" height="32" />PlayStats</h1>
            <p className="subtitle">Live gameplay analytics for the PlayStats arcade</p>
          </div>
          <nav className="masthead-links" aria-label="Links">
            <a className="button" href={ARCADE_URL}>Play the games</a>
            <a href={REPO_URL}>GitHub</a>
          </nav>
        </div>
      </header>

      <div className="page">
        {server === 'waking' && (
          <p className="banner" role="status">
            Waking the server… Free hosting sleeps when idle, so this can take up to a minute.
          </p>
        )}
        {server === 'down' && (
          <p className="banner banner-error" role="alert">
            The API is unavailable right now. Try again in a minute.
          </p>
        )}

        <div className="filters">
          <nav className="segmented view-tabs" aria-label="Game">
            {[{ slug: null, name: 'All games' }, ...games].map((g) => (
              <button
                key={g.slug ?? 'all'}
                type="button"
                aria-pressed={(game?.slug ?? null) === g.slug}
                onClick={() => open({ game: g.slug })}
              >
                {g.name}
              </button>
            ))}
          </nav>
          <div className="segmented" role="group" aria-label="Date range (last)">
            {RANGES.map((range) => (
              <button key={range} type="button" aria-pressed={view.days === range} onClick={() => open({ days: range })}>
                {range === 365 ? '1 year' : `${range} days`}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="banner banner-error" role="alert">{error}</p>}
        {games.length > 0 && (
          <Suspense fallback={<p className="empty" role="status">Loading the numbers…</p>}>
            {game ? (
              <GameView key={game.slug} game={game} days={view.days} />
            ) : (
              <Overview games={games} days={view.days} hrefFor={(slug) => viewUrl({ ...view, game: slug })} onOpen={(slug) => open({ game: slug })} />
            )}
          </Suspense>
        )}

        <footer className="footer">
          <p>Data from the PlayStats API · <a href={`${API_URL}/swagger-ui.html`}>API docs</a></p>
          <div className="segmented" role="group" aria-label="Color theme">
            {THEMES.map((t) => (
              <button key={t.value} type="button" aria-pressed={theme.choice === t.value} onClick={() => theme.setChoice(t.value)}>
                {t.label}
              </button>
            ))}
          </div>
        </footer>
      </div>
    </ThemeContext.Provider>
  )
}
