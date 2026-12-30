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

type SpacingMatch = { delta: number; row: [Projection, Projection, Projection] }

export class SmartGuides {
  private static readonly epsilon = 1e-6
  private static readonly axes = ['x', 'y'] as const
  private static readonly otherAxis = (axis: Axis) => (axis === 'x' ? 'y' : 'x')
  private static readonly midpoint = (span: Span) => (span.min + span.max) / 2
  private static readonly overlap = (first: Span, second: Span) => ({
    min: Math.max(first.min, second.min),
    max: Math.min(first.max, second.max),
  })
  private static readonly project = (
    { minX, minY, maxX, maxY }: AABB,
    axis: Axis,
  ): Projection => {
    const horizontal = { min: minX, max: maxX }
    const vertical = { min: minY, max: maxY }
    return axis === 'x'
      ? { along: horizontal, across: vertical }
      : { along: vertical, across: horizontal }
  }

  private static readonly anchors = ({ min, max }: Span) => [
    min,
    (min + max) / 2,
    max,
  ]

  private static findAlignment(
    moving: Projection,
    candidates: Projection[],
    threshold: number,
  ) {
    const movingAnchors = this.anchors(moving.along)
    let delta = Infinity
    const hits = new Map<number, Span>()

    for (const candidate of candidates) {
      for (const position of this.anchors(candidate.along)) {
        for (const anchor of movingAnchors) {
          const shift = position - anchor
          if (Math.abs(shift) > threshold) continue
          if (Math.abs(shift - delta) > this.epsilon) {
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

  private static nearestNeighbor(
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

  private static findSpacing(
    moving: Projection,
    candidates: Projection[],
    threshold: number,
  ) {
    const neighbors = candidates.filter(({ across }) => {
      const shared = this.overlap(moving.across, across)
      return shared.min <= shared.max
    })
    const before = this.nearestNeighbor(neighbors, moving.along, 'before')
    const after = this.nearestNeighbor(neighbors, moving.along, 'after')
    let match: SpacingMatch | undefined

    if (before && after) {
      const delta =
        (after.along.min -
          moving.along.max -
          (moving.along.min - before.along.max)) /
        2
      if (Math.abs(delta) <= threshold)
        match = { delta, row: [before, moving, after] }
    }
    if (before) {
      const outer = this.nearestNeighbor(
        neighbors.filter((neighbor) => neighbor !== before),
        before.along,
        'before',
      )
      if (outer)
        match = this.closestSpacing(match, [outer, before, moving], 1, threshold)
    }
    if (after) {
      const outer = this.nearestNeighbor(
        neighbors.filter((neighbor) => neighbor !== after),
        after.along,
        'after',
      )
      if (outer)
        match = this.closestSpacing(match, [moving, after, outer], -1, threshold)
    }
    return match
  }

  private static closestSpacing(
    match: SpacingMatch | undefined,
    row: SpacingMatch['row'],
    side: number,
    threshold: number,
  ) {
    const [first, middle, last] = row
    const delta =
      side *
      (middle.along.min - first.along.max - (last.along.min - middle.along.max))
    if (
      Math.abs(delta) > threshold ||
      (match && Math.abs(delta) >= Math.abs(match.delta))
    )
      return match
    return { delta, row }
  }

  private static spacingLines(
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
      const cross = this.midpoint(this.overlap(before.across, after.across))
      return this.measure(axis, before.along.max, after.along.min, cross)
    })
  }

  private static solveAxis(
    axis: Axis,
    movingBounds: AABB,
    candidates: AABB[],
    threshold: number,
  ) {
    const moving = this.project(movingBounds, axis)
    const projections = candidates.map((bounds) => this.project(bounds, axis))
    const alignment = this.findAlignment(moving, projections, threshold)
    const spacing = this.findSpacing(moving, projections, threshold)
    let delta = alignment.delta
    if (spacing && Math.abs(spacing.delta) <= Math.abs(delta)) delta = spacing.delta

    return {
      axis,
      moving,
      delta: Number.isFinite(delta) ? delta : 0,
      alignments:
        Math.abs(delta - alignment.delta) < this.epsilon
          ? alignment.hits
          : undefined,
      spacing:
        spacing && Math.abs(delta - spacing.delta) < this.epsilon
          ? spacing
          : undefined,
    }
  }

  static computeSmartGuides(
    movingBounds: AABB,
    candidates: AABB[],
    threshold: number,
  ) {
    const horizontal = this.solveAxis('x', movingBounds, candidates, threshold)
    const vertical = this.solveAxis('y', movingBounds, candidates, threshold)
    const snapDelta = XY.$(horizontal.delta, vertical.delta)
    const alignLines: GuideLine[] = []
    const spacingGuides: SpacingGuide[] = []

    for (const { axis, moving, delta, alignments, spacing } of [
      horizontal,
      vertical,
    ]) {
      const crossShift = snapDelta[this.otherAxis(axis)]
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
          ...this.spacingLines(axis, spacing.row, moving, delta, crossShift),
        )
    }

    return { snapDelta, alignLines, spacingGuides }
  }

  private static measure(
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

  private static separatedEdges(selected: Span, reference: Span) {
    if (selected.max < reference.min) return [selected.max, reference.min]
    if (reference.max < selected.min) return [selected.min, reference.max]
  }

  static computeAltMeasure(selectedBounds: AABB, referenceBounds: AABB) {
    const measureGuides: SpacingGuide[] = []
    const extensions: GuideLine[] = []
    const overlaps = AABB.collide(selectedBounds, referenceBounds)

    for (const axis of this.axes) {
      const selected = this.project(selectedBounds, axis)
      const reference = this.project(referenceBounds, axis)
      const cross = this.midpoint(this.overlap(selected.across, reference.across))
      if (overlaps) {
        measureGuides.push(
          this.measure(
            axis,
            selected.along.min,
            reference.along.min,
            this.midpoint(selected.across),
          ),
          this.measure(
            axis,
            selected.along.max,
            reference.along.max,
            this.midpoint(selected.across),
          ),
        )
        continue
      }

      const edges = this.separatedEdges(selected.along, reference.along)
      if (!edges) continue
      const [from, to] = edges
      const crossEdges = this.separatedEdges(selected.across, reference.across)
      const measureCross = crossEdges ? crossEdges[0] : cross
      measureGuides.push(this.measure(axis, from, to, measureCross))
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
}
