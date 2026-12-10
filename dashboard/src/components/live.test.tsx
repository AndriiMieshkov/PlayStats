// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchGame } from '../api'
import { LiveFeed, type FeedItem } from './LiveFeed'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Minimal stand-in for the browser's EventSource. */
class FakeEventSource {
  static last: FakeEventSource
  listeners: Record<string, (event: { data: string }) => void> = {}
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeEventSource.last = this
  }

  addEventListener(name: string, listener: (event: { data: string }) => void) {
    this.listeners[name] = listener
  }

  emit(name: string, data: string) {
    this.listeners[name]?.({ data })
  }

  close() {
    this.closed = true
  }
}

describe('watchGame', () => {
  it('passes parsed events to handlers and reports the connection', () => {
    vi.stubGlobal('EventSource', FakeEventSource)
    const score = vi.fn()
    const status = vi.fn()
    const stop = watchGame('hive-mind', { score }, status)
    const source = FakeEventSource.last

    expect(source.url).toMatch(/\/api\/games\/hive-mind\/live$/)
    source.onopen?.()
    source.emit('score', '{"username":"ada","score":12}')
    source.emit('score', '{broken')
    source.onerror?.()

    expect(score).toHaveBeenCalledExactlyOnceWith({ username: 'ada', score: 12 })
    expect(status.mock.calls).toEqual([[true], [false]])
    stop()
    expect(source.closed).toBe(true)
  })
})

describe('LiveFeed', () => {
  const at = new Date('2026-12-10T14:05:09Z')

  it('shows scores and session activity', () => {
    const items: FeedItem[] = [
      { id: 2, at, game: 'stack-tower', kind: 'score', data: { username: 'PixelPanda', score: 12_500 } },
      { id: 1, at, game: 'stack-tower', kind: 'activity', data: { type: 'quit' } },
    ]
    render(<LiveFeed items={items} connected />)
    expect(screen.getByText('PixelPanda')).toBeTruthy()
    expect(screen.getByText(/scored 12\.5K/)).toBeTruthy()
    expect(screen.getByText('A player left mid-game')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Live')
  })

  it('explains the empty state while connecting', () => {
    render(<LiveFeed items={[]} connected={false} />)
    expect(screen.getByText(/Waiting for players/)).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Connecting…')
  })
})
