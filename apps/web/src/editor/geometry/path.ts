import { type IXY } from '@gitborlando/geo'

export function vectorFillRule(node: S.Node) {
  return node.variant === 'path' ? (node.fillRule ?? 'evenodd') : 'evenodd'
}

type PathCommand = [operation: 'M' | 'L' | 'Q' | 'C', ...coordinates: IXY[]] | ['Z']

function* walkVectorPath(points: S.Point[]): Generator<PathCommand> {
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

export function traceVectorPath(path2d: Path2D, points: S.Point[]) {
  for (const [operation, first, second, third] of walkVectorPath(points)) {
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
        path2d.bezierCurveTo(first.x, first.y, second.x, second.y, third.x, third.y)
        break
      case 'Z':
        path2d.closePath()
        break
    }
  }
}

export function vectorPathToSvgD(points: S.Point[]) {
  return Array.from(walkVectorPath(points), ([operation, ...coordinates]) =>
    [operation, ...coordinates.map(({ x, y }) => `${x} ${y}`)].join(' '),
  ).join(' ')
}

// The derivative in Bernstein form is defined by successive control-point differences.
function bezierExtrema(coordinates: number[]) {
  const [first, second, third] = coordinates
    .slice(1)
    .map((coordinate, index) => coordinate - coordinates[index])
  if (third === undefined) return first === second ? [] : [first / (first - second)]

  const quadratic = first - 2 * second + third
  const linear = 2 * (second - first)
  if (!quadratic) return linear ? [-first / linear] : []

  const discriminant = linear ** 2 - 4 * quadratic * first
  if (discriminant < 0) return []

  const root = Math.sqrt(discriminant)
  const stable = -(linear + (linear < 0 ? -root : root)) / 2
  return stable ? [stable / quadratic, first / stable] : [0]
}

function bezierAt(coordinates: number[], ratio: number) {
  const levels = [...coordinates]
  for (let length = levels.length - 1; length > 0; length--) {
    for (let index = 0; index < length; index++) {
      levels[index] = (1 - ratio) * levels[index] + ratio * levels[index + 1]
    }
  }
  return levels[0]
}

function measureAxis(points: S.Point[], axis: 'x' | 'y') {
  let min = Infinity,
    max = -Infinity,
    current = 0,
    start = 0
  for (const [operation, ...vertices] of walkVectorPath(points)) {
    if (operation === 'Z') {
      current = start
      continue
    }

    const coordinates = vertices.map((vertex) => vertex[axis])
    const end = coordinates.at(-1)!
    if (operation === 'M') start = end
    const curve = [current, ...coordinates]
    const extrema = coordinates.length > 1 ? bezierExtrema(curve) : []
    const values = [
      end,
      ...extrema
        .filter((ratio) => ratio > 0 && ratio < 1)
        .map((ratio) => bezierAt(curve, ratio)),
    ]

    min = Math.min(min, ...values)
    max = Math.max(max, ...values)
    current = end
  }
  return [min, max] as const
}

export function measureVectorPathBounds(points: S.Point[]) {
  if (!points.length) return { x: 0, y: 0, width: 1, height: 1 }

  const [x, right] = measureAxis(points, 'x')
  const [y, bottom] = measureAxis(points, 'y')
  return { x, y, width: right - x || 1, height: bottom - y || 1 }
}

export function mapVectorPoint(anchor: S.Point, transform: (position: IXY) => IXY) {
  return {
    ...anchor,
    ...transform(anchor),
    ...(anchor.in && { in: transform(anchor.in) }),
    ...(anchor.out && { out: transform(anchor.out) }),
  }
}

export function normalizeVectorPath(points: S.Point[]) {
  const bounds = measureVectorPathBounds(points)
  const local = points.map((anchor) =>
    mapVectorPoint(anchor, ({ x, y }) => ({ x: x - bounds.x, y: y - bounds.y })),
  )

  return { ...bounds, points: local }
}
