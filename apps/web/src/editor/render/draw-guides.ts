import type { GuideLine, SpacingGuide } from 'src/editor/stage/guides'
import { snapHalfPixel } from 'src/editor/utils'

type ToScreen = (position: number, axis: GuideLine['axis']) => number
export type GuideColors = { lineColor: string; labelTextColor: string }

export class GuideRenderer {
  private static readonly tickRadius = 3
  static draw(
    ctx: CanvasRenderingContext2D,
    toScreen: ToScreen,
    lines: GuideLine[],
    distances: SpacingGuide[],
    colors: GuideColors,
  ) {
    if (!lines.length && !distances.length) return

    ctx.save()
    ctx.strokeStyle = colors.lineColor
    ctx.lineWidth = 1
    ctx.font = '10px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    for (const line of lines) this.drawGuideLine(ctx, toScreen, line)
    for (const guide of distances) this.drawDistanceLine(ctx, toScreen, guide)
    for (const guide of distances)
      this.drawDistanceLabel(ctx, toScreen, guide, colors)
    ctx.restore()
  }

  private static drawGuideLine(
    ctx: CanvasRenderingContext2D,
    toScreen: ToScreen,
    line: GuideLine,
  ) {
    const { axis, position, start, end, dashed } = line
    const across = axis === 'x' ? 'y' : 'x'
    const fixed = toScreen(position, axis)
    ctx.setLineDash(dashed ? [3, 3] : [])
    ctx.beginPath()
    this.segment(ctx, across, toScreen(start, across), toScreen(end, across), fixed)
    ctx.stroke()
    if (dashed) ctx.setLineDash([])
  }

  private static drawDistanceLine(
    ctx: CanvasRenderingContext2D,
    toScreen: ToScreen,
    guide: SpacingGuide,
  ) {
    const { axis, start, end, cross } = guide
    const across = axis === 'x' ? 'y' : 'x'
    const from = toScreen(start, axis)
    const to = toScreen(end, axis)
    const fixed = toScreen(cross, across)

    ctx.beginPath()
    this.segment(ctx, axis, from, to, fixed)
    this.segment(ctx, across, fixed - this.tickRadius, fixed + this.tickRadius, from)
    this.segment(ctx, across, fixed - this.tickRadius, fixed + this.tickRadius, to)
    ctx.stroke()
  }

  private static drawDistanceLabel(
    ctx: CanvasRenderingContext2D,
    toScreen: ToScreen,
    guide: SpacingGuide,
    colors: GuideColors,
  ) {
    const { axis, start, end, cross, distance } = guide
    const center = toScreen((start + end) / 2, axis)
    const horizontal = axis === 'x'
    const x = Math.round(horizontal ? center : toScreen(cross, 'x') + 15)
    const y = Math.round(horizontal ? toScreen(cross, 'y') - 10 : center)
    const text = String(Math.round(distance))
    const width = Math.ceil(ctx.measureText(text).width) + 10
    const height = 14

    ctx.beginPath()
    ctx.roundRect(x - width / 2, y - height / 2, width, height, height / 2)
    ctx.fillStyle = colors.lineColor
    ctx.fill()
    ctx.fillStyle = colors.labelTextColor
    ctx.fillText(text, x, y)
  }

  private static segment(
    ctx: CanvasRenderingContext2D,
    axis: GuideLine['axis'],
    start: number,
    end: number,
    cross: number,
  ) {
    const crisp = snapHalfPixel(cross)
    if (axis === 'x') {
      ctx.moveTo(start, crisp)
      ctx.lineTo(end, crisp)
      return
    }
    ctx.moveTo(crisp, start)
    ctx.lineTo(crisp, end)
  }
}
