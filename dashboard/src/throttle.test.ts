import { afterEach, describe, expect, it, vi } from 'vitest'
import { throttle } from './throttle'

afterEach(() => {
  vi.useRealTimers()
})

describe('throttle', () => {
  it('runs at most once per window under a steady stream of calls', () => {
    vi.useFakeTimers()
    const fn = vi.fn()
    const run = throttle(fn, 1000)
    for (let i = 0; i < 30; i++) {
      run()
      vi.advanceTimersByTime(100)
    }
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('can be cancelled', () => {
    vi.useFakeTimers()
    const fn = vi.fn()
    const run = throttle(fn, 1000)
    run()
    run.cancel()
    vi.advanceTimersByTime(2000)
    expect(fn).not.toHaveBeenCalled()
  })
})
