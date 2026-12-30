/** Finding companies by name, nickname or a near miss, and turning plain words ("calm banks under $50") into screener filters. */
import type { Row } from './data'

export interface Filters {
  sectors: string[]; group: string; q: string; minPrice: string; maxPrice: string
  maxSwing: number; minR1m: string; rsi: 'any' | 'low' | 'high'; trend: 'any' | 'above' | 'below'; nearHigh: boolean; minVol: number
  watch: boolean; sp: boolean
}
export const EMPTY: Filters = { sectors: [], group: '', q: '', minPrice: '', maxPrice: '', maxSwing: 40, minR1m: '', rsi: 'any', trend: 'any', nearHigh: false, minVol: 0, watch: false, sp: false }

const flat = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')
/** Names people type that are not the company's own. */
const NICK: Record<string, string> = { google: 'GOOGL', youtube: 'GOOGL', facebook: 'META', instagram: 'META', whatsapp: 'META', aws: 'AMZN', iphone: 'AAPL', xbox: 'MSFT', windows: 'MSFT', coke: 'KO', geico: 'BRK-B', square: 'XYZ', gillette: 'PG' }

const near = (a: string, b: string, most: number) => {
  if (Math.abs(a.length - b.length) > most) return false
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]))
    row = next
  }
  return row[b.length] <= most
}

/** 0 is the best match, null is none. */
export function rank(r: Row, typed: string): number | null {
  const q = flat(typed)
  if (!q) return 0
  const s = flat(r.s), n = flat(r.n)
  if (s === q || NICK[q] === r.s) return 0
  if (flat(r.n.split(/[\s,.]+/)[0]) === q) return 1
  if (n.startsWith(q)) return 2
  if (s.startsWith(q)) return 3
  if (r.n.toLowerCase().split(/[^a-z0-9]+/).some(w => w.startsWith(q))) return 4
  return n.includes(q) ? 5 : null
}
const almost = (r: Row, q: string) => near(flat(r.n.split(/[\s,.]+/)[0]), q, q.length > 6 ? 2 : 1)

/** The companies a search means, best first. A misspelt name is tried only when nothing else fits. */
export function search(rows: Row[], typed: string): Row[] {
  const byCap = (a: Row, b: Row) => (b.cap ?? 0) - (a.cap ?? 0)
  const q = flat(typed)
  if (!q) return [...rows].sort(byCap)
  const hits = rows.map(r => [r, rank(r, typed)] as const).filter((x): x is readonly [Row, number] => x[1] != null)
  if (hits.length) return hits.sort((a, b) => a[1] - b[1] || byCap(a[0], b[0])).map(x => x[0])
  return q.length > 3 ? rows.filter(r => almost(r, q)).sort(byCap) : []
}

/** Kinds of company. The S&P 500 come with an industry; for the others the name has to say it. */
export const GROUPS: { name: string; words: string[]; ind: RegExp; own: RegExp }[] = [
  { name: 'Chip makers', words: ['chip', 'chips', 'chipmaker', 'chipmakers', 'semiconductor', 'semiconductors'], ind: /semiconductor/i, own: /semiconductor/i },
  { name: 'Banks', words: ['bank', 'banks', 'banking'], ind: /^(diversified|regional) banks/i, own: /\bbanks?\b|bancorp|bancshares/i },
  { name: 'Insurers', words: ['insurance', 'insurer', 'insurers'], ind: /insurance|reinsurance/i, own: /insurance|assurance/i },
  { name: 'Airlines', words: ['airline', 'airlines'], ind: /airlines/i, own: /\bair ?lines?\b/i },
  { name: 'Car makers', words: ['car', 'cars', 'automaker', 'automakers', 'automobile'], ind: /automobile manufacturers/i, own: /\bmotors?\b/i },
  { name: 'Drug makers', words: ['pharma', 'pharmaceutical', 'pharmaceuticals', 'drug', 'drugs', 'medicine', 'biotech', 'biotechnology'], ind: /pharmaceuticals|biotechnology/i, own: /pharma|therapeutics|biotech/i },
  { name: 'Oil and gas', words: ['oil', 'gas', 'petroleum'], ind: /oil & gas/i, own: /\boil\b|petroleum|\bgas\b/i },
  { name: 'Software', words: ['software', 'saas'], ind: /software/i, own: /software/i },
  { name: 'Defence', words: ['defence', 'defense', 'aerospace'], ind: /aerospace & defense/i, own: /aerospace|defense/i },
  { name: 'Restaurants', words: ['restaurant', 'restaurants'], ind: /restaurants/i, own: /restaurants?/i },
  { name: 'Gold miners', words: ['gold'], ind: /^gold$/i, own: /\bgold\b/i },
  { name: 'Property trusts', words: ['reit', 'reits', 'property', 'properties'], ind: /reits?$/i, own: /\breit\b|properties|realty/i },
]
export const inGroup = (r: Row, name: string) => { const g = GROUPS.find(x => x.name === name); return !g || g.ind.test(r.ind ?? '') || g.own.test(r.n) }

const SECTORS: Record<string, string> = {
  tech: 'Information Technology', technology: 'Information Technology', it: 'Information Technology', finance: 'Financials', financial: 'Financials', financials: 'Financials',
  health: 'Health Care', healthcare: 'Health Care', medical: 'Health Care', energy: 'Energy', industrial: 'Industrials', industrials: 'Industrials', materials: 'Materials', mining: 'Materials',
  utility: 'Utilities', utilities: 'Utilities', estate: 'Real Estate', retail: 'Consumer Discretionary', food: 'Consumer Staples', staples: 'Consumer Staples', media: 'Communication Services', telecom: 'Communication Services', communication: 'Communication Services',
}
const MOODS: { words: string[]; say: string; f: Partial<Filters> }[] = [
  { words: ['calm', 'calmest', 'steady', 'stable', 'quiet'], say: 'likely swing up to 12%', f: { maxSwing: 12 } },
  { words: ['oversold'], say: 'RSI under 30', f: { rsi: 'low' } },
  { words: ['overbought'], say: 'RSI over 70', f: { rsi: 'high' } },
  { words: ['rising', 'momentum', 'climbing', 'growing'], say: 'up 5% or more this month', f: { minR1m: '5', trend: 'above' } },
  { words: ['traded', 'popular', 'active'], say: 'over 10M shares a day', f: { minVol: 10e6 } },
  { words: ['high', 'highs'], say: 'near the 52-week high', f: { nearHigh: true } },
  { words: ['cheap', 'penny'], say: 'under $10', f: { maxPrice: '10' } },
]
const FILLER = new Set('a an all any the of in on with for me my show find list get stock stocks share shares company companies firm firms maker makers near real care price prices priced usd us and that are most this month 52 week 52week sector'.split(' '))

export interface Idea { say: string; f: Partial<Filters> }
/** Reads a phrase as filters. Null when some word is not understood, so a company's name is never mistaken for one. */
export function idea(typed: string): Idea | null {
  let text = typed.toLowerCase()
  const f: Partial<Filters> = {}, say: string[] = []
  let kind = ''
  text = text.replace(/\b(under|below|less than|over|above|more than)\s*\$?\s*(\d+(?:\.\d+)?)/g, (_, w: string, v: string) => {
    if (/under|below|less/.test(w)) { f.maxPrice = v; say.push(`under $${v}`) } else { f.minPrice = v; say.push(`over $${v}`) }
    return ' '
  }).replace(/s\s*&\s*p(\s*500)?|\bsp\s*500\b/g, () => { f.sp = true; say.push('in the S&P 500'); return ' ' })
  for (const w of text.split(/[^a-z0-9]+/).filter(Boolean)) {
    const g = GROUPS.find(x => x.words.includes(w)), m = MOODS.find(x => x.words.includes(w))
    if (g) { f.group = g.name; kind = g.name }
    else if (SECTORS[w]) { f.sectors = [...new Set([...(f.sectors ?? []), SECTORS[w]])]; if (!f.group) kind = f.sectors.join(' and ') }
    else if (m) { Object.assign(f, m.f); if (!say.includes(m.say)) say.push(m.say) }
    else if (!FILLER.has(w)) return null
  }
  if (f.group) delete f.sectors
  if (!kind && !say.length) return null
  return { say: [kind || 'Companies', ...say].join(', '), f }
}

export function passes(r: Row, f: Filters, starred: (s: string) => boolean): boolean {
  const num = (s: string) => (s.trim() === '' ? null : Number(s))
  const [minP, maxP, minM] = [num(f.minPrice), num(f.maxPrice), num(f.minR1m)]
  return (!f.sectors.length || f.sectors.includes(r.sec)) && (!f.group || inGroup(r, f.group)) &&
    (minP == null || r.last >= minP) && (maxP == null || r.last <= maxP) &&
    (f.maxSwing >= 40 || r.sw * 100 <= f.maxSwing) &&
    (minM == null || (r.r1m != null && r.r1m * 100 >= minM)) &&
    (f.rsi === 'any' || (r.rsi != null && (f.rsi === 'low' ? r.rsi < 30 : r.rsi > 70))) &&
    (f.trend === 'any' || (f.trend === 'above' ? r.a200 : !r.a200)) &&
    (!f.nearHigh || (r.offhi != null && r.offhi >= -0.03)) &&
    (r.av ?? 0) >= f.minVol && (!f.sp || !!r.sp) && (!f.watch || starred(r.s))
}
