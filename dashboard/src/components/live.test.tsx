// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchGame } from '../api'
import { LiveFeed, type FeedItem } from './LiveFeed'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Minimal stand-in for the browser's EventSource. */
class FakeEventSource {
  static readonly CLOSED = 2
  static last: FakeEventSource
  static opened = 0
  readyState = 1
  listeners: Record<string, (event: { data: string }) => void> = {}
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeEventSource.last = this
    FakeEventSource.opened++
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
    vi.useFakeTimers()
    vi.stubGlobal('EventSource', FakeEventSource)
    const score = vi.fn()
    const status = vi.fn()
    const stop = watchGame('hive-mind', { score }, status)
    vi.runAllTimers()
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

  it('tries again when the server refuses the stream, until it is stopped', () => {
    vi.useFakeTimers()
    vi.stubGlobal('EventSource', FakeEventSource)
    FakeEventSource.opened = 0
    const stop = watchGame('hive-mind', {}, () => {})
    vi.runAllTimers()
    FakeEventSource.last.onerror?.() // connection lost: the browser reconnects by itself
    vi.runAllTimers()
    expect(FakeEventSource.opened).toBe(1)

    FakeEventSource.last.readyState = FakeEventSource.CLOSED // refused: the browser gives up
    FakeEventSource.last.onerror?.()
    vi.runAllTimers()
    expect(FakeEventSource.opened).toBe(2)

    FakeEventSource.last.readyState = FakeEventSource.CLOSED
    FakeEventSource.last.onerror?.()
    stop()
    vi.runAllTimers()
    expect(FakeEventSource.opened).toBe(2)
  })

  it('opens nothing when the visitor moves on at once', () => {
    vi.useFakeTimers()
    vi.stubGlobal('EventSource', FakeEventSource)
    FakeEventSource.opened = 0
    watchGame('hive-mind', {}, () => {})()
    vi.runAllTimers()
    expect(FakeEventSource.opened).toBe(0)
  })
})

describe('LiveFeed', () => {
  const at = new Date('2026-12-10T14:05:09Z')

  it('shows scores and session activity', () => {
    const items: FeedItem[] = [
      { id: 2, at, kind: 'score', data: { username: 'PixelPanda', score: 12_500 } },
      { id: 1, at, kind: 'activity', data: { type: 'quit' } },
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
