/** Two papers: 'paper' is graph paper with navy ink, 'blueprint' is the same drawing at night, light lines on dark slate. */
import { useCallback, useState } from 'react'

export type Theme = 'paper' | 'blueprint'
const KEY = 'tl.theme'
function paint(t: Theme) {
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'paper' ? '#EEF3EB' : '#0B1424')
}
export function startTheme(): Theme {
  let t: string | null = null
  try { t = localStorage.getItem(KEY) } catch { /* storage is off */ }
  const theme: Theme = t === 'paper' || t === 'blueprint' ? t : matchMedia('(prefers-color-scheme: dark)').matches ? 'blueprint' : 'paper'
  paint(theme)
  return theme
}
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(startTheme)
  const flip = useCallback(() => setTheme(t => {
    const next = t === 'paper' ? 'blueprint' : 'paper'
    paint(next)
    try { localStorage.setItem(KEY, next) } catch { /* storage is off */ }
    return next
  }), [])
  return { theme, flip }
}

/** Colours for the chart, which is drawn on a canvas and cannot read the page's CSS. */
export const INKS = {
  paper: {
    sheet: '#F8FBF6', grid: '#E3ECDF', axis: '#A9C7A4', text: '#55627A', ink: '#17233E', pencil: '#2E5AD1', up: '#1C7546', down: '#B02A22', actual: '#C2410C',
    band: 'rgba(46,90,209,.16)', bandEdge: 'rgba(46,90,209,.5)', fill: 'rgba(23,35,62,.12)', upSoft: 'rgba(28,117,70,.28)', downSoft: 'rgba(176,42,34,.28)', upMid: 'rgba(28,117,70,.55)', downMid: 'rgba(176,42,34,.55)',
    volume: 'rgba(183,121,31,.24)', volumeTop: 'rgba(183,121,31,.55)', draw: '#7A3E9D', drawFill: 'rgba(122,62,157,.10)', tag: 'rgba(248,251,246,.9)', tagInk: '#F8FBF6', upZone: 'rgba(28,117,70,.13)', downZone: 'rgba(176,42,34,.12)',
    sma20: '#B7791F', sma50: '#6B46C1', sma200: '#17233E', ema12: '#0E7490', ema26: '#BE185D', bb: '#64748B', vwap: '#4D7C0F',
  },
  blueprint: {
    sheet: '#131F35', grid: '#1D2B46', axis: '#3A5078', text: '#A3B3CC', ink: '#E8EDF6', pencil: '#8BB8FF', up: '#4FD08F', down: '#FF8A80', actual: '#FFA15F',
    band: 'rgba(139,184,255,.17)', bandEdge: 'rgba(139,184,255,.6)', fill: 'rgba(233,240,250,.14)', upSoft: 'rgba(92,211,155,.32)', downSoft: 'rgba(255,141,132,.32)', upMid: 'rgba(92,211,155,.6)', downMid: 'rgba(255,141,132,.6)',
    volume: 'rgba(240,190,95,.24)', volumeTop: 'rgba(240,190,95,.55)', draw: '#D9A8FF', drawFill: 'rgba(217,168,255,.12)', tag: 'rgba(19,31,53,.9)', tagInk: '#131F35', upZone: 'rgba(92,211,155,.15)', downZone: 'rgba(255,141,132,.15)',
    sma20: '#F0BE5F', sma50: '#BBA4FF', sma200: '#E8EDF6', ema12: '#5FD0E3', ema26: '#FF9AC6', bb: '#A3B4CC', vwap: '#C5E86C',
  },
} as const
export type Inks = { [K in keyof typeof INKS.paper]: string }
export const compareInks = (c: Inks) => [c.ink, c.pencil, c.actual, c.up]
