import assert from 'node:assert/strict'
import test from 'node:test'
import { check } from '../src/lib/alerts'
import { dice, touch } from '../scripts/test-blocks'
import { rollingVwap, vwap } from '../src/lib/indicators'
import { typicalVolume } from '../src/lib/volume'
import { toWeeks, weekly } from '../src/lib/weeks'
import { findBlocks, scan } from '../src/lib/blocks'
import { Book, niceStep } from '../src/lib/book'
import type { Row } from '../src/lib/data'
import { EMPTY, idea, passes, search } from '../src/lib/search'
import { findGaps, findLevels } from '../src/lib/levels'
import { blank, place, problem, STAKE } from '../src/lib/practice'
import { COST, RULES, testRule, wants, WARM_UP } from '../src/lib/rules'

const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)
const candles = (c: number[], wick = 0.5) => ({ t: c.map((_, i) => day(i)), o: c.map((v, i) => i ? c[i - 1] : v), h: c.map((v, i) => Math.max(v, i ? c[i - 1] : v) + wick), l: c.map((v, i) => Math.min(v, i ? c[i - 1] : v) - wick), c })
const wave = (n: number) => candles(Array.from({ length: n }, (_, i) => 100 + 10 * Math.sin(i / 8)))

test('levels sit where a wave keeps turning', () => {
  const xs = findLevels(wave(300))
  assert.ok(xs.some(l => Math.abs(l.price - 110.5) < 0.6 && l.touches >= 3))
  assert.ok(xs.some(l => Math.abs(l.price - 89.5) < 0.6 && l.touches >= 3))
  assert.deepEqual(findLevels(wave(6)), [])
})

test('a gap is kept until it is traded through, and shrinks when partly filled', () => {
  const x = candles([10, 10, 10, 20, 20, 20], 0.1)
  x.o[3] = 19.9; x.l[3] = 19.8  // opens away from the last close
  const [g, ...rest] = findGaps(x)
  assert.equal(rest.length, 0)
  assert.ok(g.up && Math.abs(g.low - 10.1) < 1e-9 && Math.abs(g.high - 19.9) < 1e-9)
  x.l[5] = 15
  assert.equal(findGaps(x)[0].high, 15)
  x.l[5] = 9
  assert.equal(findGaps(x).length, 0)
})

test('a rule trades at the open after its signal and pays costs', () => {
  const c = [...Array(WARM_UP + 10).fill(100), ...Array.from({ length: 60 }, (_, i) => 101 + i)]
  const x = candles(c), r = testRule('trend', x)!, i = wants('trend', x).indexOf(true)
  assert.equal(r.trades.length, 1)
  assert.equal(r.trades[0].in, x.t[i + 1])
  assert.ok(Math.abs(r.trades[0].from - x.o[i + 1] * (1 + COST)) < 1e-9)
  assert.ok(Math.abs(r.rule - (c[c.length - 1] / r.trades[0].from - 1)) < 1e-9)
})

test('later prices never change earlier decisions', () => {
  const full = wave(420), cut = 320
  const part = { t: full.t.slice(0, cut), o: full.o.slice(0, cut), h: full.h.slice(0, cut), l: full.l.slice(0, cut), c: full.c.slice(0, cut) }
  for (const { k } of RULES) assert.deepEqual(wants(k, full).slice(0, cut), wants(k, part))
})

test('too little history gives no result', () => assert.equal(testRule('cross', wave(210)), null))

test('the practice account keeps its books straight', () => {
  let a = place(blank(), 'buy', 'AAA', 100, 50, '2026-01-02')
  a = place(a, 'buy', 'AAA', 100, 70, '2026-01-03')
  assert.deepEqual(a.held.AAA, { n: 200, cost: 60 })
  a = place(a, 'sell', 'AAA', 200, 65, '2026-01-04')
  assert.equal(a.log[0].gain, 1000)
  assert.equal(a.cash, STAKE + 1000)
  assert.equal(a.held.AAA, undefined)
  assert.ok(problem(a, 'sell', 'AAA', 1, 65))
  assert.ok(problem(a, 'buy', 'AAA', 1e6, 65))
  assert.ok(problem(a, 'buy', 'AAA', 1.5, 65))
  assert.equal(place(a, 'buy', 'AAA', 1e6, 65, ''), a)
})

test('an alert fires once, on the right side of its price', () => {
  const list = [{ id: 1, s: 'AAA', dir: 'above' as const, p: 10 }, { id: 2, s: 'AAA', dir: 'below' as const, p: 5 }]
  const row = (last: number) => [{ s: 'AAA', last, date: '2026-01-02' }]
  assert.equal(check(list, row(7)), list)
  const hit = check(list, row(11))
  assert.equal(hit[0].hit?.p, 11)
  assert.equal(hit[1].hit, undefined)
  assert.equal(check(hit, row(12)), hit)
})

test('the order book follows its changes and notices a missed one', () => {
  const b = new Book(), d = (U: number, u: number, pu: number, bid: [string, string][]) => ({ U, u, pu, b: bid, a: [] })
  b.push(d(8, 10, 7, [['99', '9']]))          // older than the copy: ignored
  b.push(d(11, 13, 10, [['99', '4']]))        // spans the copy: applied
  assert.ok(b.reset({ lastUpdateId: 12, bids: [['99', '1'], ['98', '2']], asks: [['101', '3']] }))
  assert.equal(b.bids.get(99), 4)
  assert.ok(b.push(d(14, 15, 13, [['98', '0'], ['99.5', '1']])))
  assert.equal(b.bids.has(98), false)
  assert.deepEqual(b.best(), { bid: 99.5, ask: 101 })
  assert.deepEqual([...b.bins(1).size], [0, 5, 0, 3])
  assert.equal(b.push(d(20, 21, 19, [])), false)
  assert.equal(b.ready, false)
})

test('a copy older than the changes still held is refused', () => {
  const b = new Book()
  b.push({ U: 20, u: 22, pu: 19, b: [], a: [] })
  assert.equal(b.reset({ lastUpdateId: 5, bids: [['1', '1']], asks: [['2', '1']] }), false)
})

test('price steps are round', () => { assert.equal(niceStep(30, 130), 0.5); assert.equal(niceStep(100, 100), 1) })

test('a copy newer than every change so far does not count as a missed change', () => {
  const b = new Book(), d = (U: number, u: number, pu: number) => ({ U, u, pu, b: [] as [string, string][], a: [] as [string, string][] })
  b.push(d(1, 5, 0))
  assert.ok(b.reset({ lastUpdateId: 8, bids: [['1', '1']], asks: [['2', '1']] }))
  assert.ok(b.push(d(6, 10, 5)))
  assert.ok(b.push(d(11, 12, 10)))
  assert.equal(b.push(d(20, 22, 19)), false)
})

/** Candles from [open, close] pairs with short wicks. */
const drawn = (rows: [number, number][]) => ({ t: rows.map((_, i) => i), o: rows.map(r => r[0]), h: rows.map(r => Math.max(...r) + 0.2), l: rows.map(r => Math.min(...r) - 0.2), c: rows.map(r => r[1]) })
const path = (ps: number[]) => ps.slice(1).map((p, i) => [ps[i], p] as [number, number])
// A rise with two equal highs, a dip to 19, a new high, a pause (the green candle 17 to 18), then a fall below the dip.
const story = path([10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 22, 20, 19, 21, 24, 22, 20, 19, 22, 26, 27, 23, 20, 21, 15, 12])

test('the last green candle before a break down is a selling order block', () => {
  const { blocks, pools } = findBlocks(drawn(story))
  const b = blocks.find(q => !q.up && !q.breaker)
  assert.ok(b && Math.abs(b.low - 19.8) < 1e-9 && Math.abs(b.high - 21.2) < 1e-9 && !b.tested)
  assert.ok(pools.some(q => q.above && q.count === 2 && q.taken && Math.abs(q.price - 24.2) < 1e-9))
})

test('a buying block that price closes through becomes a selling breaker', () => {
  const b = findBlocks(drawn(story)).blocks.find(q => q.breaker)
  assert.ok(b && !b.up && Math.abs(b.low - 18.8) < 1e-9 && Math.abs(b.high - 20.2) < 1e-9)
})

test('coming back marks a block as touched, and closing through it both ways removes it', () => {
  const back = findBlocks(drawn([...story, [12, 20.5]])).blocks.find(q => !q.up && Math.abs(q.high - 21.2) < 1e-9)
  assert.ok(back?.tested)
  const gone = findBlocks(drawn([...story, [12, 23], [23, 15]])).blocks
  assert.ok(!gone.some(q => Math.abs(q.high - 21.2) < 1e-9))
})

test('hairline candles in a quiet market do not become blocks', () => {
  const tiny = path([12, 12.05, 12.1, 12.02, 11.98, 12.04, 12.2, 12.12, 12.06, 12.03, 12.3]).map(([o, c]) => [o, c] as [number, number])
  const x = drawn([...story, ...tiny]), k = story.length
  for (let i = k; i < x.c.length; i++) { x.h[i] = Math.max(x.o[i], x.c[i]); x.l[i] = Math.min(x.o[i], x.c[i]) }
  assert.ok(findBlocks(x).blocks.every(b => (b.from as number) < k))
})

test('no block ever depends on a later candle', () => {
  const roll = dice(7), rows: [number, number][] = []
  let p = 100
  for (let i = 0; i < 400; i++) { const q = p * (1 + (roll() - 0.5) * 0.06); rows.push([p, q]); p = q }
  const x = drawn(rows), log = (n: number) => { const out: string[] = []; scan({ t: x.t.slice(0, n), o: x.o.slice(0, n), h: x.h.slice(0, n), l: x.l.slice(0, n), c: x.c.slice(0, n) }, (b, i) => out.push(`${i} ${b.from} ${b.up} ${b.breaker}`)); return out }
  const whole = log(400)
  assert.ok(whole.length > 20)
  for (const n of [60, 133, 250, 399]) assert.deepEqual(log(n), whole.filter(e => +e.split(' ')[0] < n))
})

test('the history test scores a bounce, a fail and a block price never reached', () => {
  const bars = (cs: number[]) => ({ t: cs.map((_, i) => i), o: cs, h: cs.map(c => c + 0.1), l: cs.map(c => c - 0.1), c: cs })
  const flat = (v: number) => Array(30).fill(v)
  assert.equal(touch(bars([12, 11, 10, 11.5, ...flat(12)]), 0, true, 9, 10, 1)?.result, 1)
  assert.equal(touch(bars([12, 11, 10, 8.5, ...flat(12)]), 0, true, 9, 10, 1)?.result, -1)
  assert.equal(touch(bars([12, 11, 10, 9.5, ...flat(9.5)]), 0, true, 9, 10, 1)?.result, 0)
  assert.equal(touch(bars([12, 11, 11, ...flat(12)]), 0, true, 9, 10, 1), null)
  assert.equal(touch(bars([8, 9, 10, 8.5, ...flat(8)]), 0, false, 10, 11, 1)?.result, 1)
})

test('daily candles join into weeks, and forecast days land on week ends', () => {
  const s = { t: ['2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23'], o: [1, 2, 3, 4, 5], h: [2, 9, 4, 5, 6], l: [1, 1, 2, 3, 0.5], c: [2, 3, 4, 5, 5.5], v: [10, 10, 1, 2, 3] }
  const w = toWeeks(s)
  assert.deepEqual(w, { t: ['2026-12-17', '2026-12-21'], o: [1, 3], h: [9, 6], l: [1, 0.5], c: [3, 5.5], v: [20, 6] })
  assert.deepEqual(weekly(['2026-12-24', '2026-12-25', '2026-12-28', '2026-12-31', '2027-01-04'], '2026-12-23', w.t), [{ t: '2026-12-28', i: 3 }, { t: '2027-01-04', i: 4 }])
})

test('VWAP weighs prices by volume and starts again each day', () => {
  const b = { h: [10, 20, 30], l: [10, 20, 30], c: [10, 20, 30], v: [1, 3, 5] }
  assert.deepEqual(vwap(b, i => i === 0 || i === 2), [10, 17.5, 30])
  assert.deepEqual(rollingVwap(b, 2).slice(1), [17.5, 26.25])
})

test('typical volume is the middle ratio of each date', () => {
  const m = typicalVolume([{ date: 'a', vr: 0.4 }, { date: 'a', vr: 9 }, { date: 'a', vr: 0.5 }, { date: 'a', vr: null }, { date: 'b', vr: 1 }])
  assert.deepEqual([...m], [['a', 0.5], ['b', 1]])
})

const co = (s: string, n: string, cap: number, more: Partial<Row> = {}) => ({ s, n, cap, sec: 'Financials', ind: '', last: 100, sw: 0.1, av: 1e6, r1m: 0, rsi: 50, a200: true, offhi: -0.1, ...more }) as Row
const list = [co('AAPL', 'Apple Inc.', 3e6), co('APLE', 'Apple Hospitality REIT, Inc.', 3e3), co('MLP', 'Maui Land & Pineapple Company, Inc.', 300), co('GOOGL', 'Alphabet Inc.', 2e6), co('KO', 'Coca-Cola Company (The)', 3e5), co('NVDA', 'NVIDIA Corporation', 4e6, { ind: 'Semiconductors' }), co('JPM', 'JP Morgan Chase & Co.', 7e5, { ind: 'Diversified Banks', sw: 0.05, last: 40 })]
const first = (q: string) => search(list, q)[0]?.s

test('a search finds a company by name, nickname, spacing or a near miss', () => {
  assert.equal(first('apple'), 'AAPL')
  assert.equal(first('google'), 'GOOGL')
  assert.equal(first('coca cola'), 'KO')
  assert.equal(first('jpmorgan'), 'JPM')
  assert.equal(first('nvdia'), 'NVDA')
  assert.equal(first('ko'), 'KO')
  assert.equal(first('zzzzzz'), undefined)
})

test('plain words become filters, and a name never does', () => {
  const calm = idea('calm banks under $50')!
  assert.deepEqual(calm.f, { maxPrice: '50', maxSwing: 12, group: 'Banks' })
  assert.deepEqual(list.filter(r => passes(r, { ...EMPTY, ...calm.f }, () => false)).map(r => r.s), ['JPM'])
  assert.deepEqual(idea('chip stocks')!.f, { group: 'Chip makers' })
  assert.deepEqual(idea('tech in the S&P 500')!.f, { sp: true, sectors: ['Information Technology'] })
  for (const name of ['apple', 'bank of america', 'the', '']) assert.equal(idea(name), null)
})
