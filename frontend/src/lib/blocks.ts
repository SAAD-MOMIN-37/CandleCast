/** Order blocks, breaker blocks and liquidity, found from the candles alone.
 *
 *  Order block: the last candle against the move, just before price closed beyond an earlier turning point. The last
 *  red candle before a break upwards is a buying block; the last green one before a break downwards is a selling block.
 *  Breaker block: an order block that price later closed right through. It then counts for the other side.
 *  Liquidity: two or more highs (or lows) at almost the same price, where many stop orders usually sit.
 *
 *  Candles are read in order and a turning point only counts once `reach` candles have passed, so nothing here uses a
 *  candle that had not happened yet. */
import type { Candles } from './levels'

type When = string | number
export interface Block { up: boolean; breaker: boolean; low: number; high: number; from: When; since: When; tested: boolean }
export interface Pool { price: number; above: boolean; from: When; to: When; count: number; taken: boolean }

type B = Block & { done: boolean }
type P = { price: number; above: boolean; first: number; last: number; count: number; taken: number }

/** Read every candle in order. `on` hears of each block the moment it forms or turns into a breaker, with the size of a
 *  typical candle at that time; the history test in scripts/test-blocks.ts listens to it. */
export function scan(x: Candles, on?: (b: Block, i: number, typical: number) => void, reach = 3): { found: B[]; pools: P[] } {
  const n = x.c.length, pools: P[] = []
  let found: B[] = []
  let hi = -1, lo = -1       // the latest turning points that have not been closed beyond
  const range = (i: number) => i ? Math.max(x.h[i], x.c[i - 1]) - Math.min(x.l[i], x.c[i - 1]) : x.h[0] - x.l[0]
  const sums = [0]             // running total of candle sizes, so any average so far is one subtraction
  for (let i = 0; i < n; i++) sums.push(sums[i] + range(i))
  const typical = (i: number, over: number) => (sums[i + 1] - sums[Math.max(i + 1 - over, 0)]) / Math.min(i + 1, over)
  const turn = (s: number, high: boolean) => {
    for (let j = s - reach; j <= s + reach; j++) if (j !== s) {
      const past = high ? x.h[j] - x.h[s] : x.l[s] - x.l[j]
      if (past > 0 || (past === 0 && j < s)) return false
    }
    return true
  }
  for (let i = reach * 2; i < n; i++) {
    const move = typical(i, 14), near = move * 0.25, close = x.c[i]
    if (i % 200 === 0) found = found.filter(b => !b.done)
    for (const b of found) if (!b.done) {
      const through = b.up ? close < b.low : close > b.high
      if (through && b.breaker) b.done = true
      else if (through) { b.breaker = true; b.up = !b.up; b.since = x.t[i]; b.tested = false; on?.(b, i, move) }
      else if (b.up ? x.l[i] <= b.high : x.h[i] >= b.low) b.tested = true
    }
    const s = i - reach
    for (const above of [true, false]) if (turn(s, above)) {
      const p = above ? x.h[s] : x.l[s]
      if (above) hi = s
      else lo = s
      const same = pools.find(q => q.above === above && q.taken < 0 && Math.abs(q.price - p) <= near)
      if (same) { same.count++; same.last = s; same.price = above ? Math.max(same.price, p) : Math.min(same.price, p) }
      else pools.push({ price: p, above, first: s, last: s, count: 1, taken: -1 })
    }
    for (const q of pools) if (q.taken < 0 && (q.above ? x.h[i] > q.price + near : x.l[i] < q.price - near)) q.taken = i
    for (const up of [true, false]) {
      const s0 = up ? hi : lo
      if (s0 < 0 || (up ? close <= x.h[s0] : close >= x.l[s0])) continue
      if (up) hi = -1
      else lo = -1
      let j = i - 1
      while (j > s0 - reach && j > 0 && (up ? x.c[j] >= x.o[j] : x.c[j] <= x.o[j])) j--
      const against = up ? x.c[j] < x.o[j] : x.c[j] > x.o[j]
      // The move away has to be at least one typical candle, or it was only a drift.
      if (!against || (up ? close - x.l[j] : x.h[j] - close) < move) continue
      // Quiet hours, such as a weekend in gold, leave hairline candles that mean nothing.
      if (x.h[j] - x.l[j] < typical(i, 500) * 0.25) continue
      if (found.some(b => !b.done && !b.breaker && b.from === x.t[j])) continue
      const b = { up, breaker: false, low: x.l[j], high: x.h[j], from: x.t[j], since: x.t[i], tested: false, done: false }
      found.push(b); on?.(b, i, move)
    }
  }
  return { found, pools }
}

/** The open blocks and liquidity nearest to the last price, ready to draw. */
export function findBlocks(x: Candles, keep = 5): { blocks: Block[]; pools: Pool[] } {
  const n = x.c.length
  if (n < 21) return { blocks: [], pools: [] }
  const { found, pools } = scan(x)
  const now = x.c[n - 1], away = (b: Block) => now > b.high ? now - b.high : now < b.low ? b.low - now : 0
  const picked: Block[] = []
  for (const { done, ...b } of [...found].reverse().sort((p, q) => away(p) - away(q))) {
    if (done || picked.length >= keep) continue
    const covered = picked.some(q => (Math.min(q.high, b.high) - Math.max(q.low, b.low)) > 0.5 * Math.min(q.high - q.low, b.high - b.low))
    if (!covered) picked.push(b)
  }
  const real = pools.filter(q => q.count > 1), open = real.filter(q => q.taken < 0).sort((a, b) => Math.abs(a.price - now) - Math.abs(b.price - now)).slice(0, 3)
  const last = real.filter(q => q.taken >= 0).sort((a, b) => b.taken - a.taken).slice(0, 2)
  return {
    blocks: picked.sort((a, b) => b.high - a.high),
    pools: [...open, ...last].map(q => ({ price: q.price, above: q.above, from: x.t[q.first], to: x.t[q.taken < 0 ? n - 1 : q.taken], count: q.count, taken: q.taken >= 0 })),
  }
}

export const blockName = (b: Block) => `${b.up ? 'Bullish' : 'Bearish'} ${b.breaker ? 'breaker' : 'order'} block`
