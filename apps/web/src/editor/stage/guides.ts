import { AABB, XY } from '@gitborlando/geo'

type Axis = 'x' | 'y'
type Span = { min: number; max: number }
type Projection = { along: Span; across: Span }

export type GuideLine = {
  axis: Axis
  position: number
  start: number
  end: number
  dashed?: boolean
}

export type SpacingGuide = {
  axis: Axis
  start: number
  end: number
  cross: number
  distance: number
}

const epsilon = 1e-6
const axes: Axis[] = ['x', 'y']
const otherAxis = (axis: Axis) => (axis === 'x' ? 'y' : 'x')
const midpoint = (span: Span) => (span.min + span.max) / 2
const overlap = (first: Span, second: Span) => ({
  min: Math.max(first.min, second.min),
  max: Math.min(first.max, second.max),
})
const project = ({ minX, minY, maxX, maxY }: AABB, axis: Axis): Projection => {
  const horizontal = { min: minX, max: maxX }
  const vertical = { min: minY, max: maxY }
  return axis === 'x'
    ? { along: horizontal, across: vertical }
    : { along: vertical, across: horizontal }
}

const anchors = ({ min, max }: Span) => [min, (min + max) / 2, max]

function findAlignment(
  moving: Projection,
  candidates: Projection[],
  threshold: number,
) {
  const movingAnchors = anchors(moving.along)
  let delta = Infinity
  const hits = new Map<number, Span>()

  for (const candidate of candidates) {
    for (const position of anchors(candidate.along)) {
      for (const anchor of movingAnchors) {
        const shift = position - anchor
        if (Math.abs(shift) > threshold) continue
        if (Math.abs(shift - delta) > epsilon) {
          if (Math.abs(shift) >= Math.abs(delta)) continue
          delta = shift
          hits.clear()
        }

        const previous = hits.get(position) ?? candidate.across
        hits.set(position, {
          min: Math.min(previous.min, candidate.across.min),
          max: Math.max(previous.max, candidate.across.max),
        })
      }
    }
  }

  return { delta, hits }
}

function nearestNeighbor(
  candidates: Projection[],
  span: Span,
  side: 'before' | 'after',
) {
  let nearest: Projection | undefined
  for (const candidate of candidates) {
    const { min, max } = candidate.along
    if (
      side === 'before' &&
      max <= span.min &&
      (!nearest || max > nearest.along.max)
    ) {
      nearest = candidate
    }
    if (
      side === 'after' &&
      min >= span.max &&
      (!nearest || min < nearest.along.min)
    ) {
      nearest = candidate
    }
  }
  return nearest
}

type SpacingMatch = { delta: number; row: [Projection, Projection, Projection] }

function findSpacing(
  moving: Projection,
  candidates: Projection[],
  threshold: number,
) {
  const neighbors = candidates.filter(({ across }) => {
    const shared = overlap(moving.across, across)
    return shared.min <= shared.max
  })
  const before = nearestNeighbor(neighbors, moving.along, 'before')
  const after = nearestNeighbor(neighbors, moving.along, 'after')
  let match: SpacingMatch | undefined

  if (before && after) {
    const delta =
      (after.along.min - moving.along.max - (moving.along.min - before.along.max)) /
      2
    if (Math.abs(delta) <= threshold) match = { delta, row: [before, moving, after] }
  }
  if (before) {
    const outer = nearestNeighbor(
      neighbors.filter((neighbor) => neighbor !== before),
      before.along,
      'before',
    )
    if (outer) match = closestSpacing(match, [outer, before, moving], 1, threshold)
  }
  if (after) {
    const outer = nearestNeighbor(
      neighbors.filter((neighbor) => neighbor !== after),
      after.along,
      'after',
    )
    if (outer) match = closestSpacing(match, [moving, after, outer], -1, threshold)
  }
  return match
}

function closestSpacing(
  match: SpacingMatch | undefined,
  row: SpacingMatch['row'],
  side: number,
  threshold: number,
) {
  const [first, middle, last] = row
  const delta =
    side * (middle.along.min - first.along.max - (last.along.min - middle.along.max))
  if (
    Math.abs(delta) > threshold ||
    (match && Math.abs(delta) >= Math.abs(match.delta))
  )
    return match
  return { delta, row }
}

function spacingLines(
  axis: Axis,
  row: SpacingMatch['row'],
  moving: Projection,
  delta: number,
  crossShift: number,
) {
  const [first, middle, last] = row.map((projection) => {
    if (projection !== moving) return projection
    return {
      along: { min: moving.along.min + delta, max: moving.along.max + delta },
      across: {
        min: moving.across.min + crossShift,
        max: moving.across.max + crossShift,
      },
    }
  })
  return [
    [first, middle],
    [middle, last],
  ].map(([before, after]) => {
    const cross = midpoint(overlap(before.across, after.across))
    return measure(axis, before.along.max, after.along.min, cross)
  })
}

function solveAxis(
  axis: Axis,
  movingBounds: AABB,
  candidates: AABB[],
  threshold: number,
) {
  const moving = project(movingBounds, axis)
  const projections = candidates.map((bounds) => project(bounds, axis))
  const alignment = findAlignment(moving, projections, threshold)
  const spacing = findSpacing(moving, projections, threshold)
  let delta = alignment.delta
  if (spacing && Math.abs(spacing.delta) <= Math.abs(delta)) delta = spacing.delta

  return {
    axis,
    moving,
    delta: Number.isFinite(delta) ? delta : 0,
    alignments:
      Math.abs(delta - alignment.delta) < epsilon ? alignment.hits : undefined,
    spacing:
      spacing && Math.abs(delta - spacing.delta) < epsilon ? spacing : undefined,
  }
}

export function computeSmartGuides(
  movingBounds: AABB,
  candidates: AABB[],
  threshold: number,
) {
  const horizontal = solveAxis('x', movingBounds, candidates, threshold)
  const vertical = solveAxis('y', movingBounds, candidates, threshold)
  const snapDelta = XY.$(horizontal.delta, vertical.delta)
  const alignLines: GuideLine[] = []
  const spacingGuides: SpacingGuide[] = []

  for (const { axis, moving, delta, alignments, spacing } of [
    horizontal,
    vertical,
  ]) {
    const crossShift = snapDelta[otherAxis(axis)]
    for (const [position, across] of alignments ?? []) {
      alignLines.push({
        axis,
        position,
        start: Math.min(across.min, moving.across.min + crossShift),
        end: Math.max(across.max, moving.across.max + crossShift),
      })
    }
    if (spacing)
      spacingGuides.push(
        ...spacingLines(axis, spacing.row, moving, delta, crossShift),
      )
  }

  return { snapDelta, alignLines, spacingGuides }
}

function measure(
  axis: Axis,
  first: number,
  second: number,
  cross: number,
): SpacingGuide {
  return {
    axis,
    cross,
    start: Math.min(first, second),
    end: Math.max(first, second),
    distance: Math.abs(first - second),
  }
}

function separatedEdges(selected: Span, reference: Span) {
  if (selected.max < reference.min) return [selected.max, reference.min]
  if (reference.max < selected.min) return [selected.min, reference.max]
}

export function computeAltMeasure(selectedBounds: AABB, referenceBounds: AABB) {
  const measureGuides: SpacingGuide[] = []
  const extensions: GuideLine[] = []
  const overlaps = AABB.collide(selectedBounds, referenceBounds)

  for (const axis of axes) {
    const selected = project(selectedBounds, axis)
    const reference = project(referenceBounds, axis)
    const cross = midpoint(overlap(selected.across, reference.across))
    if (overlaps) {
      measureGuides.push(
        measure(
          axis,
          selected.along.min,
          reference.along.min,
          midpoint(selected.across),
        ),
        measure(
          axis,
          selected.along.max,
          reference.along.max,
          midpoint(selected.across),
        ),
      )
      continue
    }

    const edges = separatedEdges(selected.along, reference.along)
    if (!edges) continue
    const [from, to] = edges
    const crossEdges = separatedEdges(selected.across, reference.across)
    const measureCross = crossEdges ? crossEdges[0] : cross
    measureGuides.push(measure(axis, from, to, measureCross))
    if (crossEdges) {
      extensions.push({
        axis,
        position: to,
        start: Math.min(...crossEdges),
        end: Math.max(...crossEdges),
        dashed: true,
      })
    }
  }

  return {
    measureGuides: measureGuides.filter(({ distance }) => distance >= 0.5),
    extensions,
  }
}
