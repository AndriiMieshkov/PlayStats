// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminScore } from './adminApi'
import AdminApp from './AdminApp'
import { CounterTable } from './CounterTable'
import { REJECTION_REASONS } from './labels'
import { ScoresTable } from './ScoresTable'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const score = (overrides: Partial<AdminScore> = {}): AdminScore => ({
  id: 7,
  game: 'stack-tower',
  playerId: 3,
  username: 'speedy',
  score: 120,
  durationMs: 30_000,
  createdAt: '2026-12-10T12:00:00Z',
  pace: 0.8,
  ...overrides,
})

describe('ScoresTable', () => {
  it('flags fast scores and asks before removing', async () => {
    const onRemoveScore = vi.fn(async () => {})
    render(<ScoresTable scores={[score()]} onRemoveScore={onRemoveScore} onRemovePlayer={vi.fn()} />)

    expect(screen.getByText('80%')).toBeTruthy()
    expect(screen.getByText('· check')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(onRemoveScore).not.toHaveBeenCalled() // first click only arms the button
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(onRemoveScore).toHaveBeenCalledOnce())
  })

  it('does not flag normal pace', () => {
    render(<ScoresTable scores={[score({ pace: 0.25 })]} onRemoveScore={vi.fn()} onRemovePlayer={vi.fn()} />)
    expect(screen.queryByText('· check')).toBeNull()
  })
})

describe('CounterTable', () => {
  it('uses readable labels and keeps unknown names', () => {
    render(
      <CounterTable title="Rejected" counts={{ too_fast: 3, brand_new_reason: 1 }} labels={REJECTION_REASONS} empty="None" />,
    )
    expect(screen.getByText('Points faster than possible')).toBeTruthy()
    expect(screen.getByText('brand_new_reason')).toBeTruthy()
  })
})

describe('AdminApp', () => {
  it('refuses accounts without the admin role', async () => {
    // jsdom has no matchMedia; the theme hook asks for the OS color scheme
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      token: 't', player: { username: 'player1', role: 'PLAYER' },
    }))))
    render(<AdminApp />)

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'player1' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('This account is not an admin.')).toBeTruthy()
  })
})
