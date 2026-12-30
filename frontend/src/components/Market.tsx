import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Overview, Row } from '../lib/data'
import { longDate, money, pct, tone } from '../lib/format'

/** How far back to look. `full` is the median move that gets the strongest colour. */
const SPANS = [
  { k: 'r1d', label: 'Day', when: 'on the day', full: 0.02 },
  { k: 'r1w', label: 'Week', when: 'over the week', full: 0.04 },
  { k: 'r1m', label: 'Month', when: 'over the month', full: 0.08 },
  { k: 'r1y', label: 'Year', when: 'over the year', full: 0.3 },
] as const

const median = (xs: number[]) => { const v = [...xs].sort((a, b) => a - b), m = v.length >> 1; return v.length ? v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2 : 0 }

/** Tile colour from the sector's median move: green up, red down, paler when the move is small. */
function heat(v: number, full: number) {
  const a = Math.min(Math.abs(v) / full, 1)
  return `color-mix(in srgb, var(${v >= 0 ? '--up-fill' : '--down-fill'}) ${Math.round(10 + a * 60)}%, var(--sheet))`
}

function List({ title, rows, value, onOpen }: { title: string; rows: Row[]; value: (r: Row) => React.ReactNode; onOpen: (s: string) => void }) {
  return (
    <div className="mk-list">
      <h3>{title}</h3>
      <ol>
        {rows.map(r => (
          <li key={r.s}>
            <a href={`#/chart/${r.s}`} onClick={e => { e.preventDefault(); onOpen(r.s) }}>
              <b>{r.s}</b><span>{r.n}</span>
            </a>
            {value(r)}
          </li>
        ))}
      </ol>
    </div>
  )
}

interface Props { ov: Overview; rows: Row[]; watch: string[]; onOpen: (s: string) => void; onSector: (s: string) => void }

export default function Market({ ov, rows, watch, onOpen, onSector }: Props) {
  const [span, setSpan] = useState<(typeof SPANS)[number]>(SPANS[0])
  const k = span.k
  // Tiny companies jump the most every day, so the lists keep to companies worth over $2 billion.
  const large = useMemo(() => rows.some(r => r.cap) ? rows.filter(r => (r.cap ?? 0) >= 2000) : rows, [rows])
  const byMove = large.filter(r => r[k] != null).sort((a, b) => b[k]! - a[k]!)
  const byRisk = [...large].sort((a, b) => a.sw - b.sw)
  const up = rows.filter(r => (r[k] ?? 0) > 0).length, down = rows.filter(r => (r[k] ?? 0) < 0).length
  const mine = rows.filter(r => watch.includes(r.s))
  const tiles = useMemo(() => [...ov.sectors].filter(t => t.sector !== 'Unclassified').map(t => {
    const own = rows.filter(r => r.sec === t.sector && r[k] != null)
    const big = own.filter(r => (r.cap ?? 0) >= 2000).sort((a, b) => b[k]! - a[k]!)
    return { ...t, move: median(own.map(r => r[k]!)), lead: big.slice(0, 3).map(r => r.s) }
  }).sort((a, b) => b.move - a.move), [ov, rows, k])
  // Tiles slide to their new places when the period changes.
  const pick = (x: (typeof SPANS)[number]) => {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return setSpan(x)
    document.documentElement.classList.add('sorting')
    document.startViewTransition(() => flushSync(() => setSpan(x))).finished.finally(() => document.documentElement.classList.remove('sorting'))
  }

  return (
    <section className="mk" id="market" aria-labelledby="mk-h">
      <div className="mk-top">
        <div>
          <h2 id="mk-h">The market on {longDate(ov.date)}</h2>
          <p className="lede">{rows.length.toLocaleString('en-US')} US-listed companies, grouped by sector, best first. Pick a sector to screen it, or a company to chart it. <a href="#/heatmap">See them on the heatmap</a>.</p>
        </div>
        <div className="mk-side">
          <div className="seg" role="group" aria-label="Show the change over">
            {SPANS.map(x => <button key={x.k} aria-pressed={x.k === k} onClick={() => pick(x)}>{x.label}</button>)}
          </div>
          <div className="breadth" role="img" aria-label={`${up} companies rose and ${down} fell ${span.when}`}>
            <div className="breadth-bar"><span style={{ width: `${(up / (up + down || 1)) * 100}%` }} /></div>
            <p><b className="up">{up.toLocaleString('en-US')} rose</b><b className="down">{down.toLocaleString('en-US')} fell</b></p>
          </div>
        </div>
      </div>

      <ul className="heat" aria-label={`Sectors by their median move ${span.when}`}>
        {tiles.map(t => (
          <li key={t.sector} style={{ background: heat(t.move, span.full), ['--tile' as string]: `tile-${t.sector.replace(/\W/g, '')}` }}>
            <button onClick={() => onSector(t.sector)} aria-label={`${t.sector}: median ${pct(t.move, 2)} ${span.when}, ${t.companies} companies. Open in the screener`}>
              <span className="h-name">{t.sector}</span>
              <span className="h-move">{pct(t.move, k === 'r1d' ? 2 : 1)}</span>
              <span className="h-sub">{t.companies} companies</span>
              <span className="h-sub">±{(t.swing30 * 100).toFixed(0)}% likely in 30 days</span>
              <span className="h-lead">Best: {t.lead.join(', ')}</span>
            </button>
          </li>
        ))}
      </ul>

      <p className="mk-note">Companies worth over $2 billion, {span.when}:</p>
      <div className="mk-grid">
        <List title="Biggest rises" rows={byMove.slice(0, 5)} onOpen={onOpen} value={r => <span className="up">{pct(r[k], k === 'r1d' ? 2 : 1)}</span>} />
        <List title="Biggest falls" rows={byMove.slice(-5).reverse()} onOpen={onOpen} value={r => <span className="down">{pct(r[k], k === 'r1d' ? 2 : 1)}</span>} />
        <List title="Calmest, by the model" rows={byRisk.slice(0, 5)} onOpen={onOpen} value={r => <span>±{(r.sw * 100).toFixed(1)}%</span>} />
        <List title="Most volatile, by the model" rows={byRisk.slice(-5).reverse()} onOpen={onOpen} value={r => <span>±{(r.sw * 100).toFixed(1)}%</span>} />
      </div>

      {mine.length > 0 && (
        <div className="mk-watch">
          <h3>Your watchlist</h3>
          <ul>
            {mine.map(r => (
              <li key={r.s}>
                <a href={`#/chart/${r.s}`} onClick={e => { e.preventDefault(); onOpen(r.s) }}>
                  <b>{r.s}</b><span>{money(r.last)}</span><span className={tone(r[k])}>{pct(r[k], k === 'r1d' ? 2 : 1)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
