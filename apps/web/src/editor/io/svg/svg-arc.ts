import { type IXY } from '@gitborlando/geo'

export class SvgArc {
  // SVG endpoint-to-center conversion, followed by cubic segments of at most 90°.
  static toCubics(
    start: IXY,
    end: IXY,
    rx: number,
    ry: number,
    degrees: number,
    large: boolean,
    sweep: boolean,
  ) {
    const angle = (degrees * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const dx = (start.x - end.x) / 2
    const dy = (start.y - end.y) / 2
    const x = cos * dx + sin * dy
    const y = -sin * dx + cos * dy
    const correction = Math.max(1, Math.hypot(x / rx, y / ry))
    rx = Math.abs(rx) * correction
    ry = Math.abs(ry) * correction

    const normalized = { x: x / rx, y: y / ry }
    const { center, first, delta } = this.arcAngles(normalized, large, sweep)
    return this.arcSegments(first, delta, end, (px, py) => ({
      x:
        (start.x + end.x) / 2 +
        cos * rx * (px + center.x) -
        sin * ry * (py + center.y),
      y:
        (start.y + end.y) / 2 +
        sin * rx * (px + center.x) +
        cos * ry * (py + center.y),
    }))
  }

  private static arcAngles({ x, y }: IXY, large: boolean, sweep: boolean) {
    const distance = x * x + y * y
    const factor =
      (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / distance - 1))
    const center = { x: factor * y, y: -factor * x }
    const first = Math.atan2(y - center.y, x - center.x)
    const last = Math.atan2(-y - center.y, -x - center.x)
    let delta = last - first
    if (sweep && delta < 0) delta += 2 * Math.PI
    if (!sweep && delta > 0) delta -= 2 * Math.PI
    return { center, first, delta }
  }

  private static arcSegments(
    first: number,
    delta: number,
    end: IXY,
    project: (x: number, y: number) => IXY,
  ) {
    if (!Number.isFinite(delta)) throw new Error('Invalid SVG arc')
    const count = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)))
    const step = delta / count
    const handle = (4 / 3) * Math.tan(step / 4)
    return Array.from({ length: count }, (_, index) => {
      const from = first + index * step
      const to = from + step
      const cosFrom = Math.cos(from),
        sinFrom = Math.sin(from)
      const cosTo = Math.cos(to),
        sinTo = Math.sin(to)
      return [
        project(cosFrom - handle * sinFrom, sinFrom + handle * cosFrom),
        project(cosTo + handle * sinTo, sinTo - handle * cosTo),
        index === count - 1 ? end : project(cosTo, sinTo),
      ] as const
    })
  }
}
