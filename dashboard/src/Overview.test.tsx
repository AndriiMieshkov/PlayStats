// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Game } from './api'
import { Overview } from './Overview'

const games: Game[] = ['quiet', 'busy'].map((slug) => ({ slug, name: `The ${slug} one`, description: '', maxScore: 10 }))

function stubApi(status = 200) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const sessions = url.includes('/busy/') ? 30 : 10
    const body = url.includes('/leaderboard')
      ? { entries: url.includes('/busy/') ? [{ rank: 1, username: 'PixelPanda', score: 1234, achievedAt: '' }] : [] }
      : {
          game: '', days: 30, since: '', retentionDays: 90, funnel: [], playsPerDay: [{ date: '2026-12-01', starts: sessions, finishes: 5 }],
          totals: { sessions, finishedSessions: 5, completionRate: 5 / sessions, avgSessionMs: 1000, uniquePlayers: 1 },
        }
    return new Response(JSON.stringify(status === 200 ? body : { detail: 'Too many requests' }), { status })
  }))
}

beforeAll(() => {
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

describe('Overview', () => {
  it('adds the games up, lists the most played first and opens a game', async () => {
    stubApi()
    const onOpen = vi.fn()
    render(<Overview games={games} days={30} hrefFor={(slug) => `/?game=${slug}`} onOpen={onOpen} />)
    expect((await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent)).toEqual(['The busy one', 'The quiet one'])
    expect(screen.getByText('40')).toBeTruthy()
    expect(screen.getByText('25%')).toBeTruthy()
    expect(screen.getByText('PixelPanda', { exact: false })).toBeTruthy()
    expect(screen.getByText('No scores yet')).toBeTruthy()
    const link = screen.getAllByRole('link')[0]
    expect(link.getAttribute('href')).toBe('/?game=busy')
    fireEvent.click(link)
    expect(onOpen).toHaveBeenCalledWith('busy')
  })

  it('shows the reason when the API refuses', async () => {
    stubApi(429)
    render(<Overview games={games} days={30} hrefFor={() => '/'} onOpen={() => {}} />)
    expect((await screen.findByRole('alert')).textContent).toBe('Too many requests')
  })
})
