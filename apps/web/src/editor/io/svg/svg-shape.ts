import { Angle } from '@gitborlando/geo'
import { clamp, escape } from 'es-toolkit'
import { vectorPathToSvgD } from 'src/editor/geometry/path'

export class SvgShape {
  static escapeAttribute(value: string | number) {
    return `"${escape(String(value))}"`
  }

  private static ellipseArc(node: S.Ellipse) {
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

  static serialize(node: S.Node, attributes: string) {
    const { width, height } = node
    switch (node.variant) {
      case 'rect':
      case 'frame':
        return `<rect width="${width}" height="${height}" rx="${node.radius}" ${attributes}/>`
      case 'ellipse':
        if (Math.abs(node.sweepAngle) >= 360 && !node.innerRate) {
          return `<ellipse cx="${width / 2}" cy="${height / 2}" rx="${width / 2}" ry="${height / 2}" ${attributes}/>`
        }
        return `<path d="${SvgShape.ellipseArc(node)}" ${attributes}/>`
      case 'line':
      case 'path':
        return `<path d="${vectorPathToSvgD(node.points)}" ${attributes}/>`
      default:
        return ''
    }
  }
}
