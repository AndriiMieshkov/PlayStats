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
    surface: '#fcfcfb',
    grid: '#e1e0d9',
    axis: '#c3c2b7',
    muted: '#898781',
    label: '#52514e', // secondary text ink for value labels
    series1: '#2a78d6',
    series2: '#eb6834',
    funnel: ['#104281', '#1c5cab', '#2a78d6', '#5598e7', '#86b6ef'],
  },
  dark: {
    surface: '#1a1a19',
    grid: '#2c2c2a',
    axis: '#383835',
    muted: '#898781',
    label: '#c3c2b7',
    series1: '#3987e5',
    series2: '#d95926',
    funnel: ['#cde2fb', '#86b6ef', '#3987e5', '#256abf', '#184f95'],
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
