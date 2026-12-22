import { createContext, useContext, useEffect, useState } from 'react'

export type ThemeChoice = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

/**
 * Chart colors per mode. Validated with the dataviz palette checker:
 * series 1/2 pass categorical CVD + contrast checks; `funnel` is an ordinal one-hue ramp
 * ordered from the most prominent step (first stage) to the least (last stage).
 */
export const CHART_PALETTE = {
  light: {
    surface: '#fffaf0',
    grid: '#ebe0cb',
    axis: '#c9b896',
    muted: '#6f6485',
    label: '#4a3d63', // secondary text ink for value labels
    series1: '#3a5fd6',
    series2: '#d0671f',
    funnel: ['#104281', '#1c5cab', '#2a78d6', '#5598e7', '#86b6ef'],
  },
  dark: {
    surface: '#221a33',
    grid: '#372a50',
    axis: '#5a4880',
    muted: '#a99bc2',
    label: '#d6cbe6',
    series1: '#3987e5',
    series2: '#d08a1f',
    funnel: ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf'],
  },
} as const

export type ChartPalette = (typeof CHART_PALETTE)[ResolvedTheme]

const STORAGE_KEY = 'playstats.theme'
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* storage unavailable */
  }
  return 'system'
}

/** Applies the choice to <html data-theme> (CSS reads it) and tracks the OS setting for "system". */
export function useThemeState() {
  const [choice, setChoice] = useState<ThemeChoice>(readChoice)
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches)

  useEffect(() => {
    const query = darkQuery()
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (choice === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', choice)
    try {
      if (choice === 'system') localStorage.removeItem(STORAGE_KEY)
      else localStorage.setItem(STORAGE_KEY, choice)
    } catch {
      /* storage unavailable */
    }
  }, [choice])

  const resolved: ResolvedTheme = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice
  return { choice, setChoice, resolved }
}

export const ThemeContext = createContext<ResolvedTheme>('light')

export function useChartPalette(): ChartPalette {
  return CHART_PALETTE[useContext(ThemeContext)]
}
