import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

export type Route = { page: 'home' } | { page: 'chart'; symbol: string } | { page: 'screener' } | { page: 'heatmap' } | { page: 'live'; symbol: string } | { page: 'privacy' } | { page: 'terms' }

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/')
  if (parts[0] === 'chart') return { page: 'chart', symbol: (parts[1] || 'MSFT').toUpperCase() }
  if (parts[0] === 'screener') return { page: 'screener' }
  if (parts[0] === 'heatmap') return { page: 'heatmap' }
  if (parts[0] === 'live') return { page: 'live', symbol: (parts[1] || 'XAUUSDT').toUpperCase() }
  if (parts[0] === 'privacy' || parts[0] === 'terms') return { page: parts[0] }
  const old = new URLSearchParams(hash.slice(1)).get('s')  // links from the previous site: #s=AAPL
  if (old) return { page: 'chart', symbol: old.toUpperCase() }
  return { page: 'home' }
}

export const href = (r: Route) => r.page === 'chart' ? `#/chart/${r.symbol}` : r.page === 'live' ? `#/live/${r.symbol}` : r.page === 'screener' ? '#/screener' : r.page === 'home' ? '#/' : `#/${r.page}`

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash))
  useEffect(() => {
    // A new page fades over the old one where the browser can do it. Moving between two companies stays instant.
    const on = () => {
      const next = parse(location.hash), swap = () => flushSync(() => setRoute(next))
      const same = document.documentElement.dataset.page === next.page
      if (same || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return setRoute(next)
      document.startViewTransition(swap)
    }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return route
}
