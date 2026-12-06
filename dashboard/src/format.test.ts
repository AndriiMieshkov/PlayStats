import { describe, expect, it } from 'vitest'
import { formatCount, formatDay, formatDuration, formatPercent, rampIndex } from './format'

describe('formatCount', () => {
  it('groups small numbers and compacts large ones', () => {
    expect(formatCount(0)).toBe('0')
    expect(formatCount(1284)).toBe('1,284')
    expect(formatCount(12_900)).toBe('12.9K')
    expect(formatCount(4_200_000)).toBe('4.2M')
  })
})

describe('formatPercent', () => {
  it('keeps one decimal only when needed', () => {
    expect(formatPercent(0.6)).toBe('60%')
    expect(formatPercent(0.727)).toBe('72.7%')
    expect(formatPercent(0)).toBe('0%')
  })
})

describe('formatDuration', () => {
  it('formats seconds and minutes', () => {
    expect(formatDuration(null)).toBe('–')
    expect(formatDuration(2735)).toBe('2.7s')
    expect(formatDuration(125_000)).toBe('2m 5s')
    expect(formatDuration(120_000)).toBe('2m')
  })
})

describe('formatDay', () => {
  it('formats a UTC date without shifting the day', () => {
    expect(formatDay('2026-12-06')).toBe('Dec 6')
  })
})

describe('rampIndex', () => {
  it('maps first and last stages to the ends of the ramp', () => {
    expect(rampIndex(0, 4, 5)).toBe(0)
    expect(rampIndex(3, 4, 5)).toBe(4)
    expect(rampIndex(1, 3, 5)).toBe(2)
    expect(rampIndex(0, 1, 5)).toBe(0)
  })
})
