import type { Row } from './data'

/** How busy a typical company was on each date: the middle volume ratio. It is well under 1 on half days and while the
 *  market is still open, so a company is called busy only next to everyone else on the same date. */
export function typicalVolume(rows: Pick<Row, 'date' | 'vr'>[]): Map<string, number> {
  const by = new Map<string, number[]>()
  for (const r of rows) if (r.vr != null) by.set(r.date, [...(by.get(r.date) ?? []), r.vr])
  return new Map([...by].map(([d, xs]) => [d, xs.sort((a, b) => a - b)[xs.length >> 1]]))
}
