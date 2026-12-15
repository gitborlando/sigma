import type { GuideLine, SpacingGuide } from 'src/editor/stage/guides'
import { snapHalfPixel } from 'src/editor/utils'

const guideColor = '#ff3b5c'
const tickRadius = 3
type ToScreen = (position: number, axis: GuideLine['axis']) => number

export function drawGuides(
  ctx: CanvasRenderingContext2D,
  toScreen: ToScreen,
  lines: GuideLine[],
  distances: SpacingGuide[],
) {
  if (!lines.length && !distances.length) return

  ctx.save()
  ctx.strokeStyle = guideColor
  ctx.lineWidth = 1
  ctx.font = '10px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (const line of lines) drawGuideLine(ctx, toScreen, line)
  for (const guide of distances) drawDistanceLine(ctx, toScreen, guide)
  for (const guide of distances) drawDistanceLabel(ctx, toScreen, guide)
  ctx.restore()
}

function drawGuideLine(
  ctx: CanvasRenderingContext2D,
  toScreen: ToScreen,
  line: GuideLine,
) {
  const { axis, position, start, end, dashed } = line
  const across = axis === 'x' ? 'y' : 'x'
  const fixed = toScreen(position, axis)
  ctx.setLineDash(dashed ? [3, 3] : [])
  ctx.beginPath()
  segment(ctx, across, toScreen(start, across), toScreen(end, across), fixed)
  ctx.stroke()
  if (dashed) ctx.setLineDash([])
}

function drawDistanceLine(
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
  segment(ctx, axis, from, to, fixed)
  segment(ctx, across, fixed - tickRadius, fixed + tickRadius, from)
  segment(ctx, across, fixed - tickRadius, fixed + tickRadius, to)
  ctx.stroke()
}

function drawDistanceLabel(
  ctx: CanvasRenderingContext2D,
  toScreen: ToScreen,
  guide: SpacingGuide,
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
  ctx.fillStyle = guideColor
  ctx.fill()
  ctx.fillStyle = 'white'
  ctx.fillText(text, x, y)
}

function segment(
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
