/** Weekly candles, joined in the browser from the daily ones. A week is named after its first trading day. */
export interface Days { t: string[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[] }

/** The Monday of a date's week. */
export function monday(d: string): string {
  const x = new Date(d + 'T00:00:00Z')
  x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7)
  return x.toISOString().slice(0, 10)
}

export function toWeeks(s: Days): Days {
  const out: Days = { t: [], o: [], h: [], l: [], c: [], v: [] }
  let week = ''
  s.t.forEach((d, i) => {
    const m = monday(d), k = out.t.length - 1
    if (m === week) {
      out.h[k] = Math.max(out.h[k], s.h[i]); out.l[k] = Math.min(out.l[k], s.l[i]); out.c[k] = s.c[i]; out.v[k] += s.v[i]
    } else {
      week = m
      out.t.push(d); out.o.push(s.o[i]); out.h.push(s.h[i]); out.l.push(s.l[i]); out.c.push(s.c[i]); out.v.push(s.v[i])
    }
  })
  return out
}

/** One point a week from daily ones: the last day's values, placed on that week's candle. Points in the same week as
 *  `after`, or before it, are left out. */
export function weekly(dates: string[], after: string, candles: string[]): { t: string; i: number }[] {
  const at = new Map(candles.map(d => [monday(d), d])), from = monday(after), out: { t: string; i: number; m: string }[] = []
  dates.forEach((d, i) => {
    const m = monday(d), last = out[out.length - 1]
    if (m <= from) return
    if (last?.m === m) last.i = i
    else out.push({ t: at.get(m) ?? d, i, m })
  })
  return out.map(({ t, i }) => ({ t, i }))
}
