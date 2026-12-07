// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DailyPlays, Leaderboard } from '../api'
import { LeaderboardTable } from './LeaderboardTable'
import { PlaysChart } from './PlaysChart'
import { StatTiles } from './StatTiles'

beforeAll(() => {
  // Recharts' ResponsiveContainer needs ResizeObserver, which jsdom lacks
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('StatTiles', () => {
  it('shows formatted totals', () => {
    render(
      <StatTiles
        totals={{ sessions: 12_900, finishedSessions: 7, completionRate: 0.727, avgSessionMs: 2735, uniquePlayers: 3 }}
        retentionDays={90}
      />,
    )
    expect(screen.getByText('12.9K')).toBeTruthy()
    expect(screen.getByText('72.7%')).toBeTruthy()
    expect(screen.getByText('7 finished')).toBeTruthy()
    expect(screen.getByText('2.7s')).toBeTruthy()
  })

  it('shows a dash when no session finished', () => {
    render(
      <StatTiles
        totals={{ sessions: 0, finishedSessions: 0, completionRate: 0, avgSessionMs: null, uniquePlayers: 0 }}
        retentionDays={90}
      />,
    )
    expect(screen.getByText('–')).toBeTruthy()
  })

  it('explains missing player counts for long ranges', () => {
    render(
      <StatTiles
        totals={{ sessions: 5, finishedSessions: 2, completionRate: 0.4, avgSessionMs: 1000, uniquePlayers: null }}
        retentionDays={90}
      />,
    )
    expect(screen.getByText('Logged-in players, last 90 days only')).toBeTruthy()
  })
})

describe('PlaysChart', () => {
  const days: DailyPlays[] = [
    { date: '2026-12-05', starts: 10, finishes: 4 },
    { date: '2026-12-06', starts: 12, finishes: 9 },
  ]

  it('has a legend and a table view with every value', () => {
    render(<PlaysChart data={days} />)
    const legend = screen.getByRole('list', { name: 'Legend' })
    expect(within(legend).getByText('Started')).toBeTruthy()
    expect(within(legend).getByText('Finished')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Show table' }))
    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(3) // header + 2 days
    expect(within(rows[2]).getByText('Dec 6')).toBeTruthy()
    expect(within(rows[2]).getByText('12')).toBeTruthy()
    expect(within(rows[2]).getByText('9')).toBeTruthy()
  })
})

describe('LeaderboardTable', () => {
  const board = (period: 'all' | 'week', names: string[]): Leaderboard => ({
    game: 'stack-tower',
    period,
    since: null,
    entries: names.map((username, i) => ({ rank: i + 1, username, score: 100 - i, achievedAt: '2026-12-06T10:00:00Z' })),
  })

  function mockFetch(responder: (url: string) => Leaderboard | Response) {
    const fetchMock = vi.fn(async (url: string) => {
      const result = responder(url)
      return result instanceof Response ? result : new Response(JSON.stringify(result))
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('loads the all-time board and switches to this week', async () => {
    const fetchMock = mockFetch((url) => (url.includes('period=week') ? board('week', ['weekly_ace']) : board('all', ['alice', 'bob'])))
    render(<LeaderboardTable game="stack-tower" />)

    expect(await screen.findByText('alice')).toBeTruthy()
    expect(screen.getByText('bob')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'This week' }))
    expect(await screen.findByText('weekly_ace')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'This week' }).getAttribute('aria-pressed')).toBe('true')
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('period=week'), expect.anything())
  })

  it('renders usernames as text, never as HTML', async () => {
    mockFetch(() => board('all', ['<img src=x onerror=alert(1)>']))
    const { container } = render(<LeaderboardTable game="stack-tower" />)
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })

  it('shows an empty state and API errors', async () => {
    mockFetch(() => board('all', []))
    render(<LeaderboardTable game="stack-tower" />)
    expect(await screen.findByText('No scores yet.')).toBeTruthy()
    cleanup()

    mockFetch(() => new Response(JSON.stringify({ detail: 'Game not found: x' }), { status: 404 }))
    render(<LeaderboardTable game="x" />)
    await waitFor(() => expect(screen.getByText('Game not found: x')).toBeTruthy())
  })
})
