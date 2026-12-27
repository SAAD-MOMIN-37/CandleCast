import type { Index } from '../lib/data'
import { pct, tone } from '../lib/format'

/** The main US indexes under the header. The VIX has no good or bad direction, so it stays uncoloured. */
export default function IndexStrip({ list }: { list: Index[] }) {
  if (!list.length) return null
  return (
    <ul className="idx" aria-label="US indexes">
      {list.map(x => (
        <li key={x.s} title={`At the last update, ${x.date}`}><span>{x.n}</span> <b>{x.last.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> <em className={x.s === '^VIX' ? undefined : tone(x.chg)}>{pct(x.chg, 2)}</em></li>
      ))}
    </ul>
  )
}
