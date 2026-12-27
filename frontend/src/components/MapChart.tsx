import { useEffect, useState } from 'react'
import ProChart, { type Overlay, type Study } from './ProChart'
import { loadSeries, type Row, type Series } from '../lib/data'
import { money, pct, tone } from '../lib/format'
import type { Theme } from '../lib/theme'

const OVERLAYS: Overlay[] = ['sma50'], STUDIES: Study[] = ['volume'], NONE: Series[] = []

/** The chart that sits beside the heatmap: half a year of candles, the 30-day range and how the last one held. */
export default function MapChart({ row, theme, onOpen }: { row: Row; theme: Theme; onOpen: (s: string) => void }) {
  const [s, setS] = useState<Series | null>(null)
  const [failed, setFailed] = useState('')
  useEffect(() => {
    let on = true
    loadSeries(row.s).then(x => { if (on) { setS(x); setFailed('') } }).catch(() => { if (on) setFailed(row.s) })
    return () => { on = false }
  }, [row])
  const held = s?.bt ? s.bt.actual.filter((a, i) => a >= s.bt!.low[i] && a <= s.bt!.high[i]).length : null
  return (
    <aside className="hm-side" aria-label={`${row.n} chart`}>
      <div className="hm-side-top">
        <div><h2>{row.n}</h2><p><b className="tkr">{row.s}</b> {money(row.last)} <span className={tone(row.r1d)}>{pct(row.r1d, 2)}</span></p></div>
        <button className="tb" onClick={() => onOpen(row.s)}>Open full chart</button>
      </div>
      {failed === row.s ? <p className="wait">The prices of {row.s} did not load. Pick it again to retry.</p>
        : !s ? <p className="wait">Loading {row.s}…</p>
        : <ProChart s={s} bars={126} type="candles" overlays={OVERLAYS} studies={STUDIES} mode="ahead" horizon={30} others={NONE} label={`${s.n} daily prices`} theme={theme} />}
      <p className="hm-side-say">In 30 trading days it will most likely be between <b>{money(row.l30)}</b> and <b>{money(row.h30)}</b>.
        {held != null && s!.s === row.s && <> The last range we can check held on {held} of {s!.bt!.actual.length} days.</>} Not financial advice.</p>
    </aside>
  )
}
