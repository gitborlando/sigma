import { loopFor } from '@gitborlando/utils'
import { clamp, escape } from 'es-toolkit'

export function svgAttribute(value: string | number) {
  return `"${escape(String(value))}"`
}

function vectorPath(points: S.Point[]) {
  const commands: string[] = []
  const xy = (point: IXY) => `${point.x} ${point.y}`
  loopFor(points, (point, next, _, index) => {
    if (point.isStart || index === 0) commands.push(`M${xy(point)}`)
    if (point.isEnd) {
      commands.push('Z')
      return
    }
    if (point.out && next.in)
      commands.push(`C${xy(point.out)} ${xy(next.in)} ${xy(next)}`)
    else if (point.out || next.in)
      commands.push(`Q${xy(point.out ?? next.in!)} ${xy(next)}`)
    else if (!next.isStart && index < points.length - 1)
      commands.push(`L${xy(next)}`)
  })
  return commands.join(' ')
}

function ellipseArc(node: S.Ellipse) {
  const rx = node.width / 2
  const ry = node.height / 2
  const inner = clamp(node.innerRate, 0, 1)
  const start = node.startAngle
  const sweep = clamp(node.sweepAngle, -360, 360)
  const end = start + sweep
  const at = (angle: number, ratio: number) => {
    const { cos, sin } = Angle.cosSin(angle)
    return `${rx + rx * ratio * cos} ${ry + ry * ratio * sin}`
  }
  const arc = (from: number, to: number, ratio: number) => {
    const command = `A${rx * ratio} ${ry * ratio} 0`
    const direction = to > from ? 1 : 0
    if (Math.abs(to - from) === 360) {
      return `${command} 0 ${direction} ${at((from + to) / 2, ratio)} ${command} 0 ${direction} ${at(to, ratio)}`
    }
    return `${command} ${Math.abs(to - from) > 180 ? 1 : 0} ${direction} ${at(to, ratio)}`
  }

  const outline = `M${at(start, 1)} ${arc(start, end, 1)}`
  if (!inner) return `${outline} L${rx} ${ry} Z`
  if (Math.abs(sweep) === 360)
    return `${outline} Z M${at(end, inner)} ${arc(end, start, inner)} Z`
  return `${outline} L${at(end, inner)} ${arc(end, start, inner)} Z`
}

export function svgShape(node: S.Node, attributes: string) {
  const { width, height } = node
  switch (node.variant) {
    case 'rect':
    case 'frame':
      return `<rect width="${width}" height="${height}" rx="${node.radius}" ${attributes}/>`
    case 'ellipse':
      if (Math.abs(node.sweepAngle) >= 360 && !node.innerRate) {
        return `<ellipse cx="${width / 2}" cy="${height / 2}" rx="${width / 2}" ry="${height / 2}" ${attributes}/>`
      }
      return `<path d="${ellipseArc(node)}" ${attributes}/>`
    case 'line':
    case 'path':
      return `<path d="${vectorPath(node.points)}" ${attributes}/>`
    default:
      return ''
  }
}
