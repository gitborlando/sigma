import { Service, inject } from '@gitborlando/di-service'
import { AABB, type IXY } from '@gitborlando/geo'
import { firstOne, type NoopFunc } from '@gitborlando/utils'
import { listen } from '@gitborlando/utils/browser'
import { forEachRight } from 'es-toolkit'
import { untracked } from 'mobx'
import { DocHelper } from 'src/editor/doc/helper'
import { Matrix } from 'src/editor/geometry'
import { Elem } from 'src/editor/render/elem/elem'
import { RenderPipeline } from 'src/editor/render/pipeline'
import { RenderSurface } from 'src/editor/render/surface'
import { RenderTree } from 'src/editor/render/tree'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'

export const isStageOverlayEvent = (event: Event) =>
  event
    .composedPath()
    .some(
      (node) => node instanceof Element && node.hasAttribute('data-stage-overlay'),
    )

export class StageEvent extends Service {
  @observable hoverId?: string
  @observable hintId?: string

  hitSceneElems: Elem[] = []

  private eventXY = XY.$(0, 0)
  @observable private isPointerEventNone = false

  get canInteract() {
    return !this.isPointerEventNone && !this.renderPipeline.isSliceRendering
  }

  constructor(
    private readonly docHelper = inject(DocHelper),
    private readonly renderTree = inject(RenderTree),
    private readonly renderSurface = inject(RenderSurface),
    private readonly renderPipeline = inject(RenderPipeline),
    private readonly stageViewport = inject(StageViewport),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(this.yDoc.settler$.hook(this.releaseMissingNodes))
  }

  private releaseMissingNodes() {
    if (!this.yDoc.plain) return

    const graphs = this.yDoc.doc.graphs
    if (this.hoverId && !graphs[this.hoverId]) this.hoverId = undefined
    if (this.hintId && !graphs[this.hintId]) this.hintId = undefined
  }

  onCanvasInited() {
    this.effect(this.renderSurface.addEvent('mousedown', this.onMouseEvent))
    this.effect(this.renderSurface.addEvent('mousemove', this.onMouseEvent))
  }

  @action enablePointEvent() {
    this.isPointerEventNone = false
  }

  @action disablePointEvent(setbackOnPointerUp = true) {
    this.isPointerEventNone = true

    if (setbackOnPointerUp) {
      return listen('mouseup', { once: true }, this.enablePointEvent)
    }

    return this.enablePointEvent
  }

  isElemVisible(elem: Elem) {
    return elem.getVisible(untracked(() => this.stageViewport.sceneAABB))
  }

  hitsAt(clientXY: IXY) {
    const sceneXY = this.stageViewport.toSceneXY(clientXY)
    const hits: Elem[] = []
    const visit = (elem: Elem) => {
      if (elem.hidden || elem.node?.visible === false) return

      const hit =
        elem.node && elem.hitTest(Matrix.getLocalXY(sceneXY, elem.globalMatrix))
      if (elem.clip && !hit) return

      forEachRight(elem.children, visit)
      if (hit) hits.push(elem)
    }
    visit(this.renderTree.sceneRoot)
    return hits
  }

  private prepareHitTest(xy: IXY) {
    this.hitSceneElems.length = 0
    const canvasXY = this.stageViewport.toCanvasXY(xy)
    this.eventXY = this.stageViewport.sceneMatrix.invertXY(canvasXY)
    this.renderPipeline.updateRenderPriorityXY(this.eventXY)
  }

  private traverseRootElems(
    walk: (props: {
      elem: Elem
      stopped: boolean
      stopPropagation: NoopFunc
      hitList?: Elem[]
      xy?: IXY
      globalXY?: IXY
      inBounds?: boolean
    }) => any,
  ) {
    let stopped = false
    const stopPropagation = () => (stopped = true)

    const { x, y } = this.eventXY
    const pointBounds = new AABB(x, y, x, y)
    const traverse = (props: { elem: Elem; hitList?: Elem[]; xy?: IXY }) => {
      const { elem, hitList } = props
      let xy = props.xy
      if (elem.hidden) return

      const inBounds =
        !elem.node || AABB.collide(elem.estimatedPaintRect, pointBounds)
      if (elem.clip && !inBounds) return
      if (!this.isElemVisible(elem) && !elem.children.length) return

      if (xy) {
        if (elem.node?.matrix) xy = Matrix.of(elem.renderMatrix).invertXY(xy)

        const hitChildElems: Elem[] = []
        forEachRight(elem.children, (child) =>
          traverse({ elem: child, hitList: hitChildElems, xy }),
        )
        this.hitSceneElems.push(...hitChildElems)
        walk({
          elem,
          stopped,
          stopPropagation,
          hitList,
          xy,
          inBounds,
          globalXY: this.eventXY,
        })
      } else {
        forEachRight(elem.children, (child) => {
          traverse({ elem: child })
        })
        walk({ elem, stopped, stopPropagation })
      }
    }

    traverse({ elem: this.renderTree.sceneRoot, xy: this.eventXY, hitList: [] })

    const hovered = firstOne(this.hitSceneElems)
    if (!this.hintId) {
      this.hoverId =
        hovered?.id && !this.docHelper.isRootFrame(hovered.id)
          ? hovered.id
          : undefined
    }
  }

  private onMouseEvent(e: MouseEvent) {
    if (!this.canInteract) return
    // The container's native listener runs before React's delegated handlers.
    if (isStageOverlayEvent(e)) return

    if (e.type === 'mousedown' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }

    this.prepareHitTest(XY.client(e))
    this.dispatchHits(e)
  }

  private dispatchHits(e: MouseEvent) {
    this.traverseRootElems(
      ({ elem, stopped, stopPropagation, hitList, xy, globalXY, inBounds }) => {
        const hit = !!xy && inBounds !== false && elem.hitTest(xy)
        if (hit) hitList?.push(elem)
        if (stopped || !xy || !globalXY) return

        elem.eventHandle.triggerEvent({
          e,
          xy,
          globalXY,
          hit,
          stopPropagation,
          ancestors: hitList || [],
        })
      },
    )
  }
}
