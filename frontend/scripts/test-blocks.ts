/** Do order blocks work? Finds every block in the daily history with the site's own rules and checks what price did when
 *  it first came back, next to two kinds of made-up blocks.
 *
 *  These rules were fixed before the first run:
 *  - A block counts from the day after it forms. Price has 60 trading days to come back to it.
 *  - Bounce: a close one typical candle (14-day average) clear of the near edge comes before a close beyond the far edge,
 *    within 20 days of the touch. Closing beyond the far edge first is a fail. Neither is "unclear", and stays in the total.
 *  - Trade: buy (or sell short) at the next day's open after the touch, get out at the close ten days later. No costs.
 *  - Other price: same stock, same day, same height and side, but moved half to one and a half heights up or down.
 *  - Other day: the same distance and height in typical candles, on a random day of that stock within a year.
 *  - The stock closed above $1 and traded over $1 million on a median day in the 60 days before.
 *
 *  node test-blocks.cjs <folder from export_candles.py> <part> <parts>   prints one line per touch */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { scan } from '../src/lib/blocks'

export interface Bars { t: number[]; o: number[]; h: number[]; l: number[]; c: number[] }
export interface Touch { day: number; result: 1 | 0 | -1; gain: number }

/** What happened at the first return to a zone made on day `i`, or null when price never came back in time. */
export function touch(x: Bars, i: number, up: boolean, low: number, high: number, typical: number): Touch | null {
  const n = x.c.length, near = up ? high : low, far = up ? low : high, side = up ? 1 : -1
  if ((x.c[i] - near) * side <= 0) return null
  let d = i + 1
  while (d <= i + 60 && d < n && (up ? x.l[d] > near : x.h[d] < near)) d++
  if (d > i + 60 || d + 20 >= n) return null
  let result: Touch['result'] = 0
  for (let k = d; k <= d + 20 && !result; k++) {
    if ((x.c[k] - far) * side < 0) result = -1
    else if ((x.c[k] - near) * side >= typical) result = 1
  }
  return { day: d, result, gain: side * (x.c[d + 10] / x.o[d + 1] - 1) }
}

/** A small repeatable random generator, so the run gives the same answer every time. */
export function dice(seed: number) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

function main([dir, part, parts]: string[]) {
  const meta = JSON.parse(readFileSync(join(dir, 'candles.json'), 'utf8')) as { symbols: string[]; rows: number[] }
  const floats = (f: string) => { const b = readFileSync(join(dir, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
  const all = new Float64Array(floats('candles.f64') as ArrayBuffer), days = new Int32Array(floats('days.i32') as ArrayBuffer)
  const out: string[] = []
  let at = 0
  meta.symbols.forEach((s, k) => {
    const n = meta.rows[k], from = at
    at += n
    if (k % +parts !== +part || n < 300) return
    const col = (j: number) => Array.from({ length: n }, (_, i) => all[(from + i) * 5 + j])
    const x: Bars = { t: Array.from({ length: n }, (_, i) => i), o: col(0), h: col(1), l: col(2), c: col(3) }, v = col(4)
    const size = x.c.map((_, i) => i ? Math.max(x.h[i], x.c[i - 1]) - Math.min(x.l[i], x.c[i - 1]) : x.h[0] - x.l[0])
    const typical = (i: number) => { let a = 0; for (let j = i - 13; j <= i; j++) a += size[j]; return a / 14 }
    const traded = (i: number) => {
      if (i < 60 || x.c[i] < 1) return false
      const m = []; for (let j = i - 59; j <= i; j++) m.push(x.c[j] * v[j])
      return m.sort((a, b) => a - b)[30] >= 1e6
    }
    const roll = dice(k + 1)
    const note = (kind: string, up: boolean, set: string, r: Touch | null) => { if (r) out.push([s, days[from + r.day], kind, up ? 1 : 0, set, r.result, r.gain.toFixed(5)].join(',')) }
    scan(x, (b, i, a) => {
      if (!traded(i) || !(a > 0)) return
      const { up, low, high } = b, kind = b.breaker ? 'breaker' : 'order', h = high - low, side = up ? 1 : -1, near = up ? high : low, gap = (x.c[i] - near) * side
      if (gap <= 0 || h <= 0) return
      note(kind, up, 'real', touch(x, i, up, low, high, a))
      const move = (0.5 + roll()) * h * (roll() < 0.5 ? -1 : 1), shift = gap + move > 0 ? move : -move
      note(kind, up, 'price', touch(x, i, up, low - side * shift, high - side * shift, a))
      for (let go = 0; go < 20; go++) {
        const j = i + Math.round((roll() * 2 - 1) * 250)
        if (j < 74 || j >= n || Math.abs(j - i) < 20 || !traded(j)) continue
        const q = typical(j) / a, edge = x.c[j] - side * gap * q, other = edge - side * h * q
        if (Math.min(edge, other) <= 0) continue
        note(kind, up, 'day', touch(x, j, up, Math.min(edge, other), Math.max(edge, other), a * q)); break
      }
    })
  })
  writeFileSync(join(dir, `touches-${part}.csv`), out.join('\n') + '\n')
  console.log(`part ${part}: ${out.length} touches`)
}

if (process.argv[1]?.includes('test-blocks')) main(process.argv.slice(2))
