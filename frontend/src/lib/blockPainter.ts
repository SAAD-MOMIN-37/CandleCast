/** Draws order blocks as boxes and liquidity as dashed lines on a candle chart. */
import type { ISeriesPrimitive, SeriesAttachedParameter, Time } from 'lightweight-charts'
import type { Block, Pool } from './blocks'
import type { Inks } from './theme'

type Target = { useMediaCoordinateSpace: (f: (s: { context: CanvasRenderingContext2D; mediaSize: { width: number } }) => void) => void }

export class BlockPainter implements ISeriesPrimitive<Time> {
  private p: SeriesAttachedParameter<Time> | null = null
  constructor(private C: Inks, private blocks: Block[], private pools: Pool[], private last: string | number) {}
  attached(p: SeriesAttachedParameter<Time>) { this.p = p }
  detached() { this.p = null }
  updateAllViews() {}
  private at(v: string | number) { return this.p!.chart.timeScale().timeToCoordinate(v as Time) as number | null }
  paneViews() {
    const layer = (zOrder: 'bottom' | 'top', draw: (ctx: CanvasRenderingContext2D, width: number, half: number) => void) => ({
      zOrder: () => zOrder,
      renderer: () => ({
        draw: (target: Target) => {
          if (!this.p) return
          const half = this.p.chart.timeScale().options().barSpacing / 2
          target.useMediaCoordinateSpace(({ context, mediaSize }) => draw(context, mediaSize.width, half))
        },
      }),
    })
    const y = (v: number) => this.p!.series.priceToCoordinate(v)
    const box = (b: Block, width: number, half: number) => {
      const top = y(b.high), low = y(b.low), end = this.at(this.last), start = this.at(b.from)
      if (top == null || low == null || end == null || start == null) return null
      const x = Math.max(start - half, 0), right = Math.min(end + 46, width)
      return right - x < 4 ? null : { x, w: right - x, top, h: Math.max(low - top, 3) }
    }
    return [
      layer('bottom', (ctx, width, half) => {
        for (const b of this.blocks) {
          const r = box(b, width, half)
          if (!r) continue
          ctx.globalAlpha = 0.75; ctx.fillStyle = b.up ? this.C.upSoft : this.C.downSoft; ctx.fillRect(r.x, r.top, r.w, r.h)
          ctx.globalAlpha = 1; ctx.strokeStyle = b.up ? this.C.upMid : this.C.downMid; ctx.lineWidth = 1; ctx.setLineDash(b.breaker ? [5, 3] : []); ctx.strokeRect(r.x + 0.5, r.top + 0.5, r.w - 1, Math.max(r.h - 1, 1)); ctx.setLineDash([])
        }
      }),
      // Names go over the candles so they can be read.
      layer('top', (ctx, width, half) => {
        ctx.font = "600 12px 'Archivo Variable', system-ui, sans-serif"; ctx.textBaseline = 'middle'
        const used: { x: number; y: number; w: number }[] = []
        const write = (text: string, x: number, yy: number, colour: string) => {
          const w = ctx.measureText(text).width
          if (used.some(u => Math.abs(u.y - yy) < 15 && x < u.x + u.w + 8 && x + w + 8 > u.x)) return
          used.push({ x, y: yy, w })
          ctx.fillStyle = this.C.tag; ctx.fillRect(x - 4, yy - 8, w + 8, 16); ctx.fillStyle = colour; ctx.fillText(text, x, yy + 0.5)
        }
        for (const b of this.blocks) {
          const r = box(b, width, half)
          if (!r) continue
          const text = b.breaker ? 'Breaker block' : 'Order block', w = ctx.measureText(text).width
          write(text, Math.max(r.x + r.w - w - 8, 6), r.top + r.h / 2, b.up ? this.C.up : this.C.down)
        }
        for (const q of this.pools) {
          const a = this.at(q.from), b = this.at(q.to), yy = y(q.price)
          if (a == null || b == null || yy == null || b < 0) continue
          const x = Math.max(a, 0), end = Math.max(q.taken ? b : b + 20, x + 24)
          ctx.strokeStyle = this.C.actual; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(end, yy); ctx.stroke(); ctx.setLineDash([])
          const text = q.taken ? 'Liquidity taken' : 'Liquidity'
          write(text, Math.max((x + end) / 2 - ctx.measureText(text).width / 2, 6), yy + (q.above ? -11 : 12), this.C.actual)
        }
      }),
    ]
  }
}
