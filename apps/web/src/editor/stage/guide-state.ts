import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { AABB, XY } from '@gitborlando/geo'
import { listen } from '@gitborlando/utils/browser'
import { autorun, makeObservable, observable, reaction, runInAction } from 'mobx'
import type { Elem } from 'src/editor/render/elem/elem'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageEvent } from 'src/editor/stage/event'
import {
  computeAltMeasure,
  computeSmartGuides,
  type GuideLine,
  type SpacingGuide,
} from 'src/editor/stage/guides'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'

export class StageGuides extends Service {
  @observable.ref alignLines: GuideLine[] = []
  @observable.ref spacingGuides: SpacingGuide[] = []
  @observable.ref measureGuides: SpacingGuide[] = []
  @observable.ref measureExtensions: GuideLine[] = []
  @observable altPressed = false

  constructor(
    private readonly select = inject(Select),
    private readonly renderTree = inject(RenderTree),
    private readonly stageEvent = inject(StageEvent),
    private readonly stageViewport = inject(StageViewport),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  onCanvasInited(isTransforming: () => boolean) {
    this.effect(
      listen('keydown', (event) => {
        if (event.key === 'Alt') runInAction(() => (this.altPressed = true))
      }),
      listen('keyup', (event) => {
        if (event.key === 'Alt' && !event.altKey) {
          runInAction(() => (this.altPressed = false))
        }
      }),
      listen('blur', () => runInAction(() => (this.altPressed = false))),
      autorun(() => {
        const measurement =
          this.altPressed && !isTransforming() && this.getAltMeasurement()
        runInAction(() => {
          this.measureGuides = measurement ? measurement.measureGuides : []
          this.measureExtensions = measurement ? measurement.extensions : []
        })
      }),
      reaction(() => this.select.selectPageId, this.clearMoveGuides),
    )
  }

  snapMove(movingBounds: AABB, disableSnap = false) {
    if (disableSnap) {
      this.clearMoveGuides()
      return XY.$(0, 0)
    }

    const selectedIds = new Set(this.select.selectIds)
    const candidates: AABB[] = []
    for (const elem of this.renderTree.sceneElems) {
      this.collectCandidates(
        elem,
        this.stageViewport.sceneAABB,
        selectedIds,
        candidates,
      )
    }

    const { snapDelta, alignLines, spacingGuides } = computeSmartGuides(
      movingBounds,
      candidates,
      6 / this.stageViewport.zoom,
    )
    this.alignLines = alignLines
    this.spacingGuides = spacingGuides
    return snapDelta
  }

  clearMoveGuides() {
    if (this.alignLines.length) this.alignLines = []
    if (this.spacingGuides.length) this.spacingGuides = []
  }

  private collectCandidates(
    elem: Elem,
    visibleBounds: AABB,
    selectedIds: Set<ID>,
    candidates: AABB[],
  ) {
    if (elem.hidden || selectedIds.has(elem.id)) return

    const bounds = elem.aabb
    const visible = AABB.collide(bounds, visibleBounds)
    if (visible) candidates.push(bounds)
    if (elem.clip && !visible) return

    const childBounds = elem.clip
      ? new AABB(
          Math.max(bounds.minX, visibleBounds.minX),
          Math.max(bounds.minY, visibleBounds.minY),
          Math.min(bounds.maxX, visibleBounds.maxX),
          Math.min(bounds.maxY, visibleBounds.maxY),
        )
      : visibleBounds
    for (const child of elem.children)
      this.collectCandidates(child, childBounds, selectedIds, candidates)
  }

  private getAltMeasurement() {
    const selection = this.select.selectIds
      .map(this.renderTree.findElem)
      .filter(Boolean)
    if (!selection.length) return

    const { hoverId } = this.stageEvent
    if (hoverId && this.select.selection[hoverId]) return
    const parent = selection[0].parent
    const shareFrame =
      parent?.node?.variant === 'frame' &&
      selection.every((elem) => elem.parent === parent)
    let reference = hoverId ? this.renderTree.findElem(hoverId) : undefined
    if (!hoverId && shareFrame) reference = parent
    if (!reference) return

    return computeAltMeasure(
      AABB.merge(selection.map(this.observeBounds)),
      this.observeBounds(reference),
    )
  }

  private observeBounds(elem: Elem) {
    for (let ancestor = elem; ancestor?.node; ancestor = ancestor.parent) {
      this.yDoc.observedGraph(ancestor.id)
    }
    return elem.aabb
  }
}
