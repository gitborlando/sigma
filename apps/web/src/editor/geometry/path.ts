import { type IXY } from '@gitborlando/geo'

type PathCommand = [operation: 'M' | 'L' | 'Q' | 'C', ...coordinates: IXY[]] | ['Z']

type PathSink = {
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void
  bezierCurveTo(
    cx1: number,
    cy1: number,
    cx2: number,
    cy2: number,
    x: number,
    y: number,
  ): void
  closePath(): void
}

export class VectorPath {
  static fillRule(node: S.Node) {
    return node.variant === 'path' ? (node.fillRule ?? 'evenodd') : 'evenodd'
  }

  private static *walk(points: S.Point[]): Generator<PathCommand> {
    for (const [index, anchor] of points.entries()) {
      if (index === 0 || anchor.isStart) yield ['M', anchor]
      if (anchor.isEnd) {
        yield ['Z']
        continue
      }

      const next = points[index + 1]
      if (!next || next.isStart) continue
      const { out } = anchor
      const { in: incoming } = next
      if (out && incoming) yield ['C', out, incoming, next]
      else if (out || incoming) yield ['Q', (out ?? incoming)!, next]
      else yield ['L', next]
    }
  }

  static trace(path2d: PathSink, points: S.Point[]) {
    for (const [operation, first, second, third] of this.walk(points)) {
      switch (operation) {
        case 'M':
          path2d.moveTo(first.x, first.y)
          break
        case 'L':
          path2d.lineTo(first.x, first.y)
          break
        case 'Q':
          path2d.quadraticCurveTo(first.x, first.y, second.x, second.y)
          break
        case 'C':
          path2d.bezierCurveTo(
            first.x,
            first.y,
            second.x,
            second.y,
            third.x,
            third.y,
          )
          break
        case 'Z':
          path2d.closePath()
          break
      }
    }
  }

  static toSvgD(points: S.Point[]) {
    return Array.from(this.walk(points), ([operation, ...coordinates]) =>
      [operation, ...coordinates.map(({ x, y }) => `${x} ${y}`)].join(' '),
    ).join(' ')
  }

  // The derivative in Bernstein form is defined by successive control-point differences.
  private static bezierExtrema(coordinates: number[]) {
    const [first, second, third] = coordinates
      .slice(1)
      .map((coordinate, index) => coordinate - coordinates[index])
    if (third === undefined)
      return first === second ? [] : [first / (first - second)]

    const quadratic = first - 2 * second + third
    const linear = 2 * (second - first)
    if (!quadratic) return linear ? [-first / linear] : []

    const discriminant = linear ** 2 - 4 * quadratic * first
    if (discriminant < 0) return []

    const root = Math.sqrt(discriminant)
    const stable = -(linear + (linear < 0 ? -root : root)) / 2
    return stable ? [stable / quadratic, first / stable] : [0]
  }

  private static bezierAt(coordinates: number[], ratio: number) {
    const levels = [...coordinates]
    for (let length = levels.length - 1; length > 0; length--) {
      for (let index = 0; index < length; index++) {
        levels[index] = (1 - ratio) * levels[index] + ratio * levels[index + 1]
      }
    }
    return levels[0]
  }

  private static measureAxis(points: S.Point[], axis: 'x' | 'y') {
    let min = Infinity,
      max = -Infinity,
      current = 0,
      start = 0
    for (const [operation, ...vertices] of this.walk(points)) {
      if (operation === 'Z') {
        current = start
        continue
      }

      const coordinates = vertices.map((vertex) => vertex[axis])
      const end = coordinates.at(-1)!
      if (operation === 'M') start = end
      const curve = [current, ...coordinates]
      const extrema = coordinates.length > 1 ? this.bezierExtrema(curve) : []
      const values = [
        end,
        ...extrema
          .filter((ratio) => ratio > 0 && ratio < 1)
          .map((ratio) => this.bezierAt(curve, ratio)),
      ]

      min = Math.min(min, ...values)
      max = Math.max(max, ...values)
      current = end
    }
    return [min, max] as const
  }

  static measureBounds(points: S.Point[]) {
    if (!points.length) return { x: 0, y: 0, width: 1, height: 1 }

    const [x, right] = this.measureAxis(points, 'x')
    const [y, bottom] = this.measureAxis(points, 'y')
    return { x, y, width: right - x || 1, height: bottom - y || 1 }
  }

  static mapPoint(anchor: S.Point, transform: (position: IXY) => IXY) {
    return {
      ...anchor,
      ...transform(anchor),
      ...(anchor.in && { in: transform(anchor.in) }),
      ...(anchor.out && { out: transform(anchor.out) }),
    }
  }

  static normalize(points: S.Point[]) {
    const bounds = this.measureBounds(points)
    const local = points.map((anchor) =>
      this.mapPoint(anchor, ({ x, y }) => ({ x: x - bounds.x, y: y - bounds.y })),
    )

    return { ...bounds, points: local }
  }

  static reflectPoint(origin: IXY, control = origin) {
    return { x: 2 * origin.x - control.x, y: 2 * origin.y - control.y }
  }
}
