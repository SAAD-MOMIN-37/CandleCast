import { useEffect, useRef, useState } from 'react'
import { CandlestickSeries, ColorType, createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import { findBlocks, blockName, type Block, type Pool } from '../lib/blocks'
import { BlockPainter } from '../lib/blockPainter'
import tested from '../lib/blocks-test.json'
import type { Market } from '../lib/live'
import { INKS, type Theme } from '../lib/theme'

const SPANS = [['5m', '5 min'], ['15m', '15 min'], ['1h', '1 hour'], ['4h', '4 hours'], ['1d', '1 day']] as const
type Span = typeof SPANS[number][0]
interface Bar { t: number; o: number; h: number; l: number; c: number }
/** Chart times are the viewer's own clock, written as if they were UTC because that is what the chart prints. */
const local = (ms: number) => Math.floor(ms / 1000) - new Date(ms).getTimezoneOffset() * 60

export default function Candles({ m, theme, digits }: { m: Market; theme: Theme; digits: number }) {
  const box = useRef<HTMLDivElement>(null), chart = useRef<IChartApi | null>(null), series = useRef<ISeriesApi<'Candlestick'> | null>(null), painter = useRef<BlockPainter | null>(null)
  const [span, setSpan] = useState<Span>('1h')
  const [bars, setBars] = useState<{ key: string; list: Bar[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState<number | null>(null)
  const [found, setFound] = useState<{ blocks: Block[]; pools: Pool[] }>({ blocks: [], pools: [] })
  const key = `${m.s}.${span}`, C = INKS[theme]
  const price = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })

  // Past candles once, then the current one as it forms. A finished candle joins the list.
  useEffect(() => {
    let dead = false, ws: WebSocket | null = null, timer = 0, tries = 0
    setFailed(false); setNow(null)
    const start = async () => {
      try {
        const r = await fetch(`https://fapi.binance.com/fapi/v1/klines?symbol=${m.s}&interval=${span}&limit=500`)
        if (!r.ok) throw new Error(String(r.status))
        const ks = await r.json() as (string | number)[][]
        if (dead) return
        const list = ks.map(k => ({ t: local(+k[0]), o: +k[1], h: +k[2], l: +k[3], c: +k[4] }))
        setBars({ key, list }); setNow(list[list.length - 1].c); setFailed(false); tries = 0
        ws = new WebSocket(`wss://fstream.binance.com/market/stream?streams=${m.s.toLowerCase()}@kline_${span}`)
        ws.onmessage = e => {
          const k = JSON.parse(e.data as string).data?.k
          if (!k || dead) return
          const b = { t: local(+k.t), o: +k.o, h: +k.h, l: +k.l, c: +k.c }
          series.current?.update({ time: b.t as UTCTimestamp, open: b.o, high: b.h, low: b.l, close: b.c }); setNow(b.c)
          if (k.x) setBars(cur => cur?.key === key ? { key, list: [...cur.list.filter(x => x.t < b.t), b] } : cur)
        }
        ws.onclose = () => { if (!dead) timer = window.setTimeout(start, 5000) }
      } catch { if (!dead) { if (++tries >= 2) setFailed(true); timer = window.setTimeout(start, Math.min(5000 * 2 ** tries, 60_000)) } }
    }
    start()
    return () => { dead = true; clearTimeout(timer); ws?.close() }
  }, [m.s, span, key])

  useEffect(() => {
    const c = createChart(box.current!, { autoSize: true, layout: { fontFamily: "'Archivo Variable', system-ui, sans-serif", fontSize: 12, attributionLogo: false }, timeScale: { rightOffset: 9, timeVisible: true, minBarSpacing: 1.5 } })
    const s = c.addSeries(CandlestickSeries, { borderVisible: false })
    chart.current = c; series.current = s
    return () => { c.remove(); chart.current = null; series.current = null; painter.current = null }
  }, [])
  useEffect(() => {
    chart.current?.applyOptions({ layout: { background: { type: ColorType.Solid, color: C.sheet }, textColor: C.text }, grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } }, rightPriceScale: { borderColor: C.axis }, timeScale: { borderColor: C.axis, timeVisible: span !== '1d' } })
    series.current?.applyOptions({ upColor: C.up, downColor: C.down, wickUpColor: C.up, wickDownColor: C.down, priceLineColor: C.text, priceFormat: { type: 'price', precision: digits, minMove: 10 ** -digits } })
  }, [C, digits, span])
  const shown = useRef('')
  useEffect(() => {
    const s = series.current, c = chart.current
    if (!s || !c || !bars || bars.key !== key) return
    if (shown.current !== key) {
      s.setData(bars.list.map(b => ({ time: b.t as UTCTimestamp, open: b.o, high: b.h, low: b.l, close: b.c })))
      c.priceScale('right').applyOptions({ autoScale: true })
      const see = box.current!.clientWidth < 560 ? 55 : 130
      c.timeScale().setVisibleLogicalRange({ from: bars.list.length - see, to: bars.list.length + 8 }); shown.current = key
    }
    // The last candle may still be forming, so blocks come from the finished ones only.
    const list = bars.list.slice(0, -1), x = { t: list.map(b => b.t), o: list.map(b => b.o), h: list.map(b => b.h), l: list.map(b => b.l), c: list.map(b => b.c) }
    const f = findBlocks(x)
    if (painter.current) s.detachPrimitive(painter.current)
    painter.current = new BlockPainter(C, f.blocks, f.pools, bars.list[bars.list.length - 1].t)
    s.attachPrimitive(painter.current); setFound(f)
  }, [bars, key, C])

  return (
    <>
      <div className="toolbar"><div className="seg" role="group" aria-label="Candle length">{SPANS.map(([k, l]) => <button key={k} aria-pressed={span === k} onClick={() => setSpan(k)}>{l}</button>)}</div></div>
      <div className="live-body">
        <div className="live-box candles"><div ref={box} className="candle-box" role="img" aria-label={`${m.name} candles with order blocks`} />
          {(!bars || bars.key !== key) && <p className="live-wait">{failed ? 'Your browser could not reach Binance. It is blocked in some countries and on some networks, and by some ad blockers. The stock pages still work.' : 'Getting the candles.'}</p>}
        </div>
        <aside className="live-side" aria-label={`${m.name} now`}>
          <h2>{m.name}</h2>
          <p className="live-price">{now == null ? '–' : price(now)}</p>
          <h3>Order blocks near the price</h3>
          <BlockList blocks={found.blocks} pools={found.pools} price={price} />
        </aside>
      </div>
    </>
  )
}

/** What the test on past prices found (training/score_blocks.py). */
function Tested() {
  const rows = [['Order block', tested.groups.find(g => g.kind === 'order' && g.side === 'all')!], ['Breaker block', tested.groups.find(g => g.kind === 'breaker' && g.side === 'all')!]] as const
  const total = rows.reduce((a, [, g]) => a + g.touches, 0)
  return (
    <section className="bk-test">
      <h3>Do they work? We checked</h3>
      <p>When price came back, how often did it bounce before closing through the block?</p>
      <table>
        <thead><tr><th scope="col"><span className="sr">Kind</span></th><th scope="col">Real</th><th scope="col">Made up</th></tr></thead>
        <tbody>{rows.map(([name, g]) => <tr key={name}><th scope="row">{name}</th><td>{g.real.bounce}%</td><td>{g.day.bounce}%</td></tr>)}</tbody>
      </table>
      <p>Almost no difference, so a block alone is not a reason to buy or sell. Made-up blocks have the same size and distance, on random days. Tested on daily candles of {tested.companies.toLocaleString('en-US')} US stocks since 2010: {total.toLocaleString('en-US')} returns to a block. Gold, crypto and shorter candles were not tested.</p>
    </section>
  )
}

export function BlockList({ blocks, pools, price }: { blocks: Block[]; pools: Pool[]; price: (v: number) => string }) {
  const open = pools.filter(q => !q.taken)
  return (
    <>
      {blocks.length ? <ul className="bk-list">{blocks.map(b => <li key={`${b.from}${b.up}${b.breaker}`}><b className={b.up ? 'up' : 'down'}>{blockName(b)}</b><em>{price(b.low)} – {price(b.high)}</em><span>{b.tested ? 'Price has come back to it' : 'Not touched yet'}</span></li>)}</ul>
        : <p className="dk-empty">No open order block in these candles.</p>}
      {open.length > 0 && <><h3>Liquidity</h3><ul className="bk-list">{open.map(q => <li key={`${q.price}${q.above}`}><b>{price(q.price)}</b><em>{q.count} equal {q.above ? 'highs' : 'lows'}</em></li>)}</ul></>}
      <Tested />
      <details className="bk-help"><summary>What these mean</summary>
        <p><b>Order block:</b> the last candle against the move, just before price broke an earlier high or low.</p>
        <p><b>Breaker block:</b> an order block that price closed right through. It now counts for the other side.</p>
        <p><b>Liquidity:</b> highs or lows at almost the same price, where stop orders tend to gather.</p>
        <p>These follow fixed rules, so they can differ from blocks you mark by hand.</p>
      </details>
    </>
  )
}
