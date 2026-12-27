import type { Index } from '../lib/data'
import { pct, tone } from '../lib/format'

const COPIES = [0, 1, 2, 3]   // enough to fill a wide screen twice, so the loop has no gap

/** The main US indexes under the header, drifting from left to right. They stop under the pointer or a finger, and stand
 *  still for people who asked for less motion. The VIX has no good or bad direction, so it stays uncoloured. */
export default function IndexStrip({ list }: { list: Index[] }) {
  if (!list.length) return null
  return (
    <div className="idx" role="region" aria-label="US indexes" tabIndex={0}>
      <div className="idx-run">
        {COPIES.map(k => (
          <ul key={k} aria-hidden={k > 0 || undefined}>
            {list.map(x => (
              <li key={x.s} title={`At the last update, ${x.date}`}><span>{x.n}</span> <b>{x.last.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> <em className={x.s === '^VIX' ? undefined : tone(x.chg)}>{pct(x.chg, 2)}</em></li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  )
}
