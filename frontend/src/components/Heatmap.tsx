import { useEffect, useMemo, useRef, useState } from 'react'
import type { Meta, Row } from '../lib/data'
import { compact, longDate, money, pct, tone } from '../lib/format'
import { search } from '../lib/search'
import type { Theme } from '../lib/theme'
import { treemap, type Box } from '../lib/treemap'
import MapChart from './MapChart'
import { typicalVolume } from '../lib/volume'
import { LiveTag, usePref } from './Workspace'

type Pick = 'all' | 'up' | 'down' | 'volume'
const TOP = 50
const WIDE = '(min-width: 1180px)'

type Colour = 'r1d' | 'r1w' | 'r1m' | 'r3m' | 'r1y' | 'sw'
type Size = 'cap' | 'traded' | 'equal'
type Universe = 'sp' | 'big'
type Palette = 'classic' | 'safe'
const COLOURS: { k: Colour; label: string; long: string; max: number }[] = [
  { k: 'r1d', label: '1 day', long: 'Change over one day', max: 0.03 },
  { k: 'r1w', label: '1 week', long: 'Change over one week', max: 0.06 },
  { k: 'r1m', label: '1 month', long: 'Change over one month', max: 0.12 },
  { k: 'r3m', label: '3 months', long: 'Change over three months', max: 0.25 },
  { k: 'r1y', label: '1 year', long: 'Change over one year', max: 0.5 },
  { k: 'sw', label: 'Risk', long: 'Likely 30-day swing, from the model', max: 0.25 },
]
const SIZES: { k: Size; label: string }[] = [
  { k: 'cap', label: 'Company value' }, { k: 'traded', label: 'Money traded a day' }, { k: 'equal', label: 'All the same' },
]
type RGB = [number, number, number]
// Small moves sit close to the page, big ones stand out: pale tiles on paper, dark tiles at night.
const TILES: Record<Theme, { flat: RGB; risk: RGB } & Record<Palette, { down: RGB; up: RGB }>> = {
  paper: { flat: [221, 228, 217], risk: [62, 44, 134], classic: { down: [158, 32, 26], up: [20, 104, 60] }, safe: { down: [176, 78, 8], up: [28, 82, 176] } },
  blueprint: { flat: [38, 52, 78], risk: [112, 78, 214], classic: { down: [200, 48, 42], up: [18, 124, 70] }, safe: { down: [178, 86, 14], up: [40, 104, 212] } },
}   // orange and blue stay apart for red-green colour blindness
const HEAD = 22, GAP = 2

const mix = (a: RGB, b: RGB, k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)) as RGB
const light = (c: RGB) => {
  const [r, g, b] = c.map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const css = (c: RGB) => `rgb(${c.join(',')})`
function paint(v: number | null, by: Colour, max: number, pal: Palette, theme: Theme): { background: string; color: string } {
  const { flat: FLAT, risk: RISK } = TILES[theme]
  let c = FLAT
  if (v != null) {
    c = by === 'sw' ? mix(FLAT, RISK, Math.min(Math.max(v - 0.04, 0) / (max - 0.04), 1))
      : mix(FLAT, v >= 0 ? TILES[theme][pal].up : TILES[theme][pal].down, Math.sqrt(Math.min(Math.abs(v) / max, 1)))
  }
  const l = light(c)
  return { background: css(c), color: 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? '#FFFFFF' : '#000000' }  // whichever reads better
}
const show = (v: number | null, by: Colour) => v == null ? '–' : by === 'sw' ? `±${(v * 100).toFixed(1)}%` : pct(v, by === 'r1d' ? 2 : 1)

function Spark({ ys }: { ys: number[] }) {
  if (ys.length < 2) return null
  const lo = Math.min(...ys), hi = Math.max(...ys)
  const d = ys.map((y, i) => `${i ? 'L' : 'M'}${((i / (ys.length - 1)) * 200).toFixed(1)} ${(38 - ((y - lo) / (hi - lo || 1)) * 34).toFixed(1)}`).join('')
  return <svg viewBox="0 0 200 42" aria-hidden="true"><path d={d} /></svg>
}

/** The most valuable company on the map, shown beside it until another is picked. */
const groupsTop = (rs: Row[]) => rs.reduce<Row | undefined>((a, r) => !a || (r.cap ?? 0) > (a.cap ?? 0) ? r : a, undefined)

interface Props {
  theme: Theme
  rows: Row[]; meta: Meta | null; onOpen: (s: string) => void; onSector: (s: string) => void
  watch: { has: (s: string) => boolean; list: string[] }
}

export default function Heatmap({ rows, meta, onOpen, onSector, watch, theme }: Props) {
  const hasCap = useMemo(() => rows.some(r => r.cap), [rows])
  const [by, setBy] = usePref<Colour>('tl.heat.by', 'r1d')
  const [wanted, setSize] = usePref<Size>('tl.heat.size', 'cap')
  const [pal, setPal] = usePref<Palette>('tl.heat.pal', 'classic')
  const size: Size = wanted === 'cap' && !hasCap ? 'traded' : wanted
  const [uni, setUni] = usePref<Universe>('tl.heat.uni', 'sp')
  const [sector, setSector] = useState('')
  const [mine, setMine] = useState(false)
  const [pick, setPick] = useState<Pick>('all')
  const [beside, setBeside] = usePref('tl.heat.chart', true)
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches)
  const [chosen, setChosen] = useState('')
  useEffect(() => {
    const m = matchMedia(WIDE), on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  const [q, setQ] = useState('')
  const [hover, setHover] = useState<{ r: Row; b: Box } | null>(null)
  const [full, setFull] = useState(false)
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null)
  const [dim, setDim] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setDim({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    const onFull = () => setFull(document.fullscreenElement === frame.current)
    document.addEventListener('fullscreenchange', onFull)
    return () => { ro.disconnect(); document.removeEventListener('fullscreenchange', onFull) }
  }, [])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setHover(null) }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [])

  const spec = COLOURS.find(c => c.k === by)!
  const sectors = useMemo(() => [...new Set(rows.map(r => r.sec))].sort(), [rows])
  // The map holds the S&P 500 or the 1,000 biggest companies: thousands of tiles would be specks. A chosen sector
  // and the watchlist look through every company, up to the same number of tiles.
  const pool = useMemo(() => {
    const bySize = [...rows].sort((a, b) => (b.cap ?? 0) - (a.cap ?? 0))
    if (mine) return bySize
    if (uni === 'sp') return bySize.filter(r => r.sp !== 0)
    return (sector ? bySize.filter(r => r.sec === sector) : bySize).slice(0, 1000)
  }, [rows, uni, sector, mine])
  const hasVolume = useMemo(() => rows.some(r => r.vr), [rows])
  const usual = useMemo(() => typicalVolume(rows), [rows])
  const shown = useMemo(() => {
    const all = pool.filter(r => (!sector || r.sec === sector) && (!mine || watch.has(r.s)))
    const move = (r: Row) => r[by === 'sw' ? 'r1d' : by] ?? 0
    if (pick === 'up') return all.filter(r => move(r) > 0).sort((a, b) => move(b) - move(a)).slice(0, TOP)
    if (pick === 'down') return all.filter(r => move(r) < 0).sort((a, b) => move(a) - move(b)).slice(0, TOP)
    const busy = (r: Row) => (r.vr ?? 0) / (usual.get(r.date) || 1)
    if (pick === 'volume') return all.filter(r => busy(r) >= 1.5).sort((a, b) => busy(b) - busy(a)).slice(0, TOP)
    return all
  }, [pool, sector, mine, watch, pick, by, usual])
  const split = beside && wide
  const side = split ? shown.find(r => r.s === chosen) ?? groupsTop(shown) : undefined
  const groups = useMemo(() => {
    const worth = (r: Row) => size === 'equal' ? 1 : Math.max(size === 'cap' ? (r.cap ?? 0) : (r.av ?? 0) * r.last / 1e6, 0.001)
    // One sector on its own is split by industry instead.
    const key = (r: Row) => sector ? r.ind || r.sec : r.sec
    const m = new Map<string, Row[]>()
    shown.forEach(r => m.set(key(r), [...(m.get(key(r)) ?? []), r]))
    const gs = [...m].map(([name, rs]) => {
      const sorted = [...rs].sort((a, b) => worth(b) - worth(a)), sum = rs.reduce((a, r) => a + worth(r), 0)
      const known = rs.filter(r => r[by] != null), base = known.reduce((a, r) => a + worth(r), 0)
      return { name, sorted, sum, move: base ? known.reduce((a, r) => a + r[by]! * worth(r), 0) / base : null, worth }
    }).sort((a, b) => b.sum - a.sum)
    const areas = treemap(gs.map(g => g.sum), { x: 0, y: 0, w: dim.w, h: dim.h })
    return gs.map((g, i) => {
      const a = areas[i], head = a.w > 60 && a.h > 60 ? HEAD : 0
      const inner = { x: a.x + GAP, y: a.y + GAP + head, w: Math.max(a.w - 2 * GAP, 0), h: Math.max(a.h - 2 * GAP - head, 0) }
      return { ...g, a, head, tiles: treemap(g.sorted.map(g.worth), inner) }
    })
  }, [shown, size, by, sector, dim])

  const n = q.trim().toLowerCase()
  const found = useMemo(() => n ? new Set(search(rows, n).map(r => r.s)) : null, [rows, n])
  const hit = (r: Row) => !found || found.has(r.s)
  const hits = n ? shown.filter(hit).length : 0
  const ups = shown.filter(r => (r[by] ?? 0) > 0).length, downs = shown.filter(r => (r[by] ?? 0) < 0).length
  const date = meta?.data_end ?? rows[0]?.date
  const toggleFull = () => { if (document.fullscreenElement) document.exitFullscreen(); else frame.current?.requestFullscreen().catch(() => {}) }

  const tip = hover && (() => {
    const { r, b } = hover, left = b.x + b.w + 250 < dim.w ? b.x + b.w + 8 : Math.max(b.x - 248, 4)
    return (
      <div className="hm-tip" style={{ left: Math.min(left, Math.max(dim.w - 244, 4)), top: Math.max(Math.min(b.y, dim.h - 254), 4) }} aria-hidden="true">
        <p className="hm-tip-h"><b>{r.s}</b> {r.n}</p>
        <p className="hm-tip-p">{money(r.last)} <span className={tone(r.r1d)}>{pct(r.r1d, 2)}</span></p>
        <Spark ys={r.spark} />
        <dl>
          <div><dt>1 month</dt><dd className={tone(r.r1m)}>{pct(r.r1m)}</dd></div>
          <div><dt>1 year</dt><dd className={tone(r.r1y)}>{pct(r.r1y)}</dd></div>
          <div><dt>Company value</dt><dd>{r.cap ? `$${r.cap >= 1e6 ? `${(r.cap / 1e6).toFixed(2)}T` : compact(r.cap * 1e6)}` : '–'}</dd></div>
          {r.vr != null && <div><dt>Volume against average</dt><dd>{r.vr.toFixed(1)}×</dd></div>}
          <div><dt>Likely 30-day swing</dt><dd>±{(r.sw * 100).toFixed(1)}%</dd></div>
        </dl>
      </div>
    )
  })()

  return (
    <section className="hm" aria-labelledby="hm-h">
      <div className="hm-top">
        <div>
          <h1 id="hm-h">Market heatmap</h1>
          <p className="lede">Each tile is a company. A bigger tile means a {size === 'cap' ? 'more valuable company' : size === 'traded' ? 'more heavily traded stock' : 'company, all drawn the same size'}; the colour shows {by === 'sw' ? 'how far the model expects the price to swing' : `how the price moved over ${spec.label.replace('1 ', 'one ').replace('3 ', 'three ')}`}. {split ? 'Pick a tile to see its chart beside the map.' : 'Pick a tile to open its chart.'}</p>
        </div>
        {date && <LiveTag meta={meta} date={date} />}
      </div>

      <div className="hm-frame" ref={frame}>
        <div className="toolbar" role="toolbar" aria-label="Heatmap settings">
          <div className="seg" role="group" aria-label="Colour by">
            {COLOURS.map(c => <button key={c.k} aria-pressed={by === c.k} title={c.long} onClick={() => setBy(c.k)}>{c.label}</button>)}
          </div>
          <div className="seg" role="group" aria-label="Which companies">
            <button aria-pressed={uni === 'sp'} onClick={() => setUni('sp')}>S&amp;P 500</button>
            <button aria-pressed={uni === 'big'} onClick={() => setUni('big')} title="The 1,000 most valuable US-listed companies">Top 1,000</button>
          </div>
          <div className="seg" role="group" aria-label="Show only">
            <button aria-pressed={pick === 'all'} onClick={() => setPick('all')}>All</button>
            <button aria-pressed={pick === 'up'} onClick={() => setPick('up')} title={`The ${TOP} biggest rises`}>Top gainers</button>
            <button aria-pressed={pick === 'down'} onClick={() => setPick('down')} title={`The ${TOP} biggest falls`}>Top losers</button>
            {hasVolume && <button aria-pressed={pick === 'volume'} onClick={() => setPick('volume')} title={`The ${TOP} that stand out most: volume against their own 20-day average, at least 1.5 times what was typical for the market that day`}>Unusual volume</button>}
          </div>
          <label className="hm-pick"><span>Size</span>
            <select value={size} onChange={e => setSize(e.target.value as Size)}>
              {SIZES.filter(s => s.k !== 'cap' || hasCap).map(s => <option key={s.k} value={s.k}>{s.label}</option>)}
            </select>
          </label>
          <label className="hm-pick"><span>Sector</span>
            <select value={sector} onChange={e => { setSector(e.target.value); setHover(null) }}>
              <option value="">All sectors</option>
              {sectors.map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="hm-find"><span className="sr">Find a company on the map</span>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find on the map" autoComplete="off" />
          </label>
          <label className="hm-check"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} /> Watchlist only</label>
          <label className="hm-check"><input type="checkbox" checked={pal === 'safe'} onChange={e => setPal(e.target.checked ? 'safe' : 'classic')} /> Blue and orange</label>
          {wide && <label className="hm-check"><input type="checkbox" checked={beside} onChange={e => setBeside(e.target.checked)} /> Chart beside the map</label>}
          <button className="tb" onClick={toggleFull}>{full ? 'Leave full screen' : 'Full screen'}</button>
        </div>

        <div className={`hm-main${side ? ' split' : ''}`}>
        <div className="hm-box" ref={box} onMouseLeave={() => setHover(null)}>
          {groups.map(g => (
            <div key={g.name}>
              {g.head > 0 && (
                <button className="hm-sec" style={{ left: g.a.x + GAP, top: g.a.y + GAP, width: g.a.w - 2 * GAP, height: HEAD - 2 }} disabled={!!sector}
                  onClick={() => { setSector(g.name); setHover(null) }} title={sector ? g.name : `Show only ${g.name}`}>
                  <span>{g.name}</span>{g.a.w > 170 && <b>{show(g.move, by)}</b>}
                </button>
              )}
              {g.sorted.map((r, i) => {
                const b = g.tiles[i], fs = Math.min(Math.max(Math.min(b.w / (r.s.length * 0.78 + 0.6), b.h / 2.7), 0), 34)
                return (
                  <a key={r.s} href={`#/chart/${r.s}`} className={`hm-tile${n ? hit(r) ? ' hit' : ' dim' : side?.s === r.s ? ' hit' : ''}`} aria-current={side?.s === r.s || undefined}
                    aria-label={`${r.s}, ${r.n}: ${show(r[by], by)}`}
                    style={{ left: b.x, top: b.y, width: Math.max(b.w - 1, 0), height: Math.max(b.h - 1, 0), fontSize: fs, ...paint(r[by], by, spec.max, pal, theme) }}
                    onClick={e => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); if (split) { setChosen(r.s); return } if (document.fullscreenElement) document.exitFullscreen(); onOpen(r.s) }}
                    onMouseEnter={() => setHover({ r, b })} onFocus={() => setHover({ r, b })} onBlur={() => setHover(null)}>
                    {fs >= 8 && <b>{r.s}</b>}
                    {fs >= 12 && b.w >= 44 && b.h >= 30 && <span>{show(r[by], by)}</span>}
                  </a>
                )
              })}
            </div>
          ))}
          {shown.length === 0 && <p className="hm-empty">{mine ? 'No starred company here. Star one on its chart page, or untick “Watchlist only”.' : pick === 'volume' ? 'No company here stood out by volume on this day.' : rows.length ? 'No company here matches these filters.' : 'Loading the map…'}</p>}
          {tip}
        </div>
        {side && <MapChart row={side} theme={theme} onOpen={s => { if (document.fullscreenElement) document.exitFullscreen(); onOpen(s) }} />}
        </div>

        <div className="hm-foot">
          <div className="hm-scale">
            <span>{by === 'sw' ? 'Calm, ±4%' : `−${spec.max * 100}% or more`}</span>
            <i aria-hidden="true">{(by === 'sw' ? [0.04, 0.08, 0.12, 0.16, 0.2, 0.25] : [-1, -0.5, -0.15, 0, 0.15, 0.5, 1].map(k => k * spec.max)).map(v => <em key={v} style={{ background: paint(v, by, spec.max, pal, theme).background }} />)}</i>
            <span>{by === 'sw' ? 'Wild, ±25% or more' : `+${spec.max * 100}% or more`}</span>
          </div>
          <p aria-live="polite">
            {n ? `${hits} ${hits === 1 ? 'company matches' : 'companies match'} “${q.trim()}”` : by === 'sw' ? `${shown.length} companies` : <><b className="up">{ups} rose</b>, <b className="down">{downs} fell</b></>}
            {pick === 'volume' && date && usual.has(date) && <>. A typical company traded {usual.get(date)!.toFixed(1)}× its average volume that day; these stand out from it.</>}
          </p>
          {sector && <div className="hm-back"><button className="tb" onClick={() => setSector('')}>Show all sectors</button><button className="tb" onClick={() => onSector(sector)}>Screen {sector}</button></div>}
        </div>
      </div>
      {date && <p className="note">Prices of {longDate(date)}. Company values from Yahoo Finance, updated once a week. A learning project, not financial advice.</p>}
    </section>
  )
}
