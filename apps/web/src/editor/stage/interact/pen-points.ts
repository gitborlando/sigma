import { type IXY } from '@gitborlando/geo'
import { mapVectorPoint } from 'src/editor/geometry/path'

export function constrainPenAngle(origin: IXY, position: IXY) {
  const dx = position.x - origin.x
  const dy = position.y - origin.y
  const step = Math.PI / 4
  const angle = Math.round(Math.atan2(dy, dx) / step) * step
  const length = Math.hypot(dx, dy)
  return {
    x: origin.x + Math.cos(angle) * length,
    y: origin.y + Math.sin(angle) * length,
  }
}

export const reflectPenHandle = (anchor: IXY, handle: IXY) => ({
  x: 2 * anchor.x - handle.x,
  y: 2 * anchor.y - handle.y,
})

export function findPenSubpath(points: S.Point[], index: number) {
  let start = index
  while (start > 0 && !points[start].isStart && !points[start - 1].isEnd) start--

  let end = index
  while (end < points.length - 1 && !points[end].isEnd && !points[end + 1].isStart)
    end++

  const closed = !!points[end].isEnd
  const duplicate =
    closed &&
    start !== end &&
    points[start].x === points[end].x &&
    points[start].y === points[end].y
  return { start, end, closed, duplicate }
}

export function movePenAnchor(points: S.Point[], index: number, position: IXY) {
  const anchor = points[index]
  const { start, end, duplicate } = findPenSubpath(points, index)
  const dx = position.x - anchor.x
  const dy = position.y - anchor.y

  return points.map((point, pointIndex) => {
    const movesWithAnchor = duplicate && index === start && pointIndex === end
    if (pointIndex !== index && !movesWithAnchor) return point
    return mapVectorPoint(point, ({ x, y }) => ({ x: x + dx, y: y + dy }))
  })
}

export function removePenAnchor(points: S.Point[], index: number) {
  const { start, end, closed, duplicate } = findPenSubpath(points, index)
  const anchors = points.slice(start, duplicate ? end : end + 1)
  if (anchors.length <= 2) return points

  anchors.splice(index - start, 1)
  const first = anchors[0]
  anchors[0] = { ...first, isStart: true }
  if (duplicate) {
    const incoming = index === start ? first.in : points[end].in
    anchors.push({
      ...points[end],
      x: first.x,
      y: first.y,
      ...(incoming ? { in: incoming } : {}),
    })
    if (!incoming) delete anchors.at(-1)!.in
  } else if (closed) {
    anchors[anchors.length - 1] = { ...anchors.at(-1)!, isEnd: true }
  }

  return [...points.slice(0, start), ...anchors, ...points.slice(end + 1)]
}

export function penAnchorHandles(points: S.Point[], index: number) {
  const anchor = points[index]
  const { start, end, duplicate } = findPenSubpath(points, index)
  if (duplicate && index === end) return undefined
  const incomingIndex = duplicate && index === start ? end : index

  return {
    anchor,
    incoming: points[incomingIndex].in,
    incomingIndex,
    outgoing: anchor.out,
  }
}
