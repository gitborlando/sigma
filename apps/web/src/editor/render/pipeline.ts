import { Service, inject } from '@gitborlando/di-service'
import { AABB } from '@gitborlando/geo'
import { Signal } from '@gitborlando/signal'
import { Disposer } from '@gitborlando/toolkit/disposer'
import { createTraverser } from '@gitborlando/toolkit/traverser'
import type { NoopFunc } from '@gitborlando/utils'
import { untracked } from 'mobx'
import { Matrix, max } from 'src/editor/geometry'
import { abs, round } from 'src/editor/geometry/base'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { Elem } from 'src/editor/render/elem/elem'
import { RenderSurface } from 'src/editor/render/surface'
import { RenderTree } from 'src/editor/render/tree'
import { Setting } from 'src/editor/setting'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageViewport } from 'src/editor/stage/viewport'
import { rgba } from 'src/shared/color'
import TinyQueue from 'tinyqueue'

const dpr = devicePixelRatio

export type SurfaceRenderType =
  | 'firstFullRender'
  | 'nextFullRender'
  | 'partialRender'

export class RenderPipeline extends Service {
  renderTopCanvas$ = Signal.create<CanvasRenderingContext2D>()

  private bufferCanvas = new OffscreenCanvas(0, 0)
  private bufferCtx = this.bufferCanvas.getContext('2d')!

  private renderType?: SurfaceRenderType
  private renderTasks: NoopFunc[] = []
  private rafRequest = this.createRafRequest()

  private topCanvasRequest?: number

  private fullRenderElemsMinHeap: TinyQueue<{
    elem: Elem
    selfIndex: number
    layerIndex: number
  }> = new TinyQueue()
  @observable private hasPendingSlices = false

  private elemLatestPaintRectMap?: Map<Elem, AABB>
  private DEV_dirtyArea?: AABB

  private renderPriorityXY = XY.$(0, 0)

  private accumulatedErrorX = 0
  private accumulatedErrorY = 0

  constructor(
    private readonly setting = inject(Setting),
    private readonly renderTree = inject(RenderTree),
    private readonly renderSurface = inject(RenderSurface),
    private readonly stageViewport = inject(StageViewport),
    private readonly elemDrawer = inject(ElemDrawer),
    private readonly stageTextEditor = inject(StageTextEditor),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  get isSliceRendering() {
    return this.setting.needSliceRender && this.hasPendingSlices
  }

  onCanvasInited() {
    this.effect(
      reaction(
        () => this.stageTextEditor.editingNodeId,
        (nodeId, previousId) => {
          this.renderTree.elements.get(previousId)?.dirty()
          this.renderTree.elements.get(nodeId)?.dirty()
          this.requestRenderTopCanvas()
        },
      ),
    )
    this.effect(
      this.renderTree.hasDirty$.hook(() => this.requestRender('partialRender')),
    )
    this.effect(() => {
      if (this.topCanvasRequest !== undefined)
        cancelAnimationFrame(this.topCanvasRequest)
    })
    this.effect(this.onViewportChange())
    this.effect(this.DEV_showDirtyRect())
    this.stageViewport.onWheelZoom(this.renderSurface)
    this.requestRenderTopCanvas()
  }

  updateRenderPriorityXY(xy: IXY) {
    this.renderPriorityXY = XY.of(xy)
  }

  isElemVisible(elem: Elem, latestPaintRect?: AABB) {
    return elem.getVisible(
      untracked(() => this.stageViewport.sceneAABB),
      latestPaintRect,
    )
  }

  private onViewportChange() {
    const { width, height } = this.stageViewport.bound
    this.bufferCanvas.width = width * dpr
    this.bufferCanvas.height = height * dpr

    return Disposer.combine(
      reaction(
        () => this.stageViewport.zoom,
        () => {
          this.requestRender('firstFullRender')
          this.requestRenderTopCanvas()
        },
      ),
      reaction(
        () => XY.of(this.stageViewport.offset),
        (offset, prevOffset) => {
          this.translate(offset, prevOffset)
          this.requestRenderTopCanvas()
        },
      ),
      reaction(
        () => ({ ...this.stageViewport.bound }),
        ({ width, height }) => {
          this.bufferCanvas.width = width * dpr
          this.bufferCanvas.height = height * dpr
          this.requestRender('firstFullRender')
          this.requestRenderTopCanvas()
        },
      ),
    )
  }

  requestFullRender() {
    this.requestRender('firstFullRender')
  }

  private requestRender(type: SurfaceRenderType) {
    if (this.renderType === type) return
    this.renderType = type

    if (type !== 'partialRender') this.renderTree.dirtyElems.clear()
    if (type === 'partialRender' && this.renderTasks.length) return

    if (type === 'firstFullRender') this.calcFullRenderElemsMinHeap()
    if (type !== 'nextFullRender') this.renderTasks.length = 0

    this.renderTasks.push(() => {
      if (type === 'firstFullRender' || this.setting.fullRender) {
        this.renderSurface.clearSurface()
      }
      const isPartialRender = type === 'partialRender' && !this.setting.fullRender
      isPartialRender ? this.partialRender() : this.fullRender()
    })

    this.rafRequest((next) => {
      this.renderSurface.ctxSaveRestore(() => this.renderTasks.pop()?.())
      this.renderType = undefined
      if (this.renderTasks.length) next()
    })
  }

  requestRenderTopCanvas() {
    if (this.topCanvasRequest !== undefined) return

    this.topCanvasRequest = requestAnimationFrame(() => {
      this.topCanvasRequest = undefined

      const resetCtx = this.renderSurface.setCurrentCtxType('topCanvas')
      this.renderSurface.clearSurface()
      this.renderSurface.ctxSaveRestore((ctx) => {
        this.renderSurface.transformTopCanvas()
        this.renderTopCanvas$.dispatch(ctx)
      })
      resetCtx()
    })
  }

  private calcFullRenderElemsMinHeap() {
    this.fullRenderElemsMinHeap = new TinyQueue(undefined, (a, b) => {
      if (a.layerIndex !== b.layerIndex) return a.layerIndex - b.layerIndex

      const aDistance = XY.center(AABB.rect(a.elem.aabb)).minus(
        this.renderPriorityXY,
      )
      const bDistance = XY.center(AABB.rect(b.elem.aabb)).minus(
        this.renderPriorityXY,
      )
      const aLane = max(abs(aDistance.x), abs(aDistance.y))
      const bLane = max(abs(bDistance.x), abs(bDistance.y))
      return aLane - bLane
    })

    this.renderTree.sceneRoot.children.forEach((elem, selfIndex) => {
      if (!this.isElemVisible(elem)) return
      this.fullRenderElemsMinHeap.push({ elem, selfIndex, layerIndex: 0 })
    })
    this.setPendingSlices()
  }

  private drawElem(elem: Elem, shouldRender?: (elem: Elem) => boolean) {
    if (elem.hidden || elem.id === this.stageTextEditor.editingNodeId) return
    if (shouldRender && !shouldRender(elem)) return

    const visible = this.isElemVisible(elem, this.elemLatestPaintRectMap?.get(elem))
    if (!visible && (elem.clip || !elem.children.length)) return

    let drawSelf = visible
    if (this.setting.ignoreUnVisible && elem.optimize) {
      const visualSize = this.renderSurface.getVisualSize(elem.aabb)
      if (visualSize.x < 2 && visualSize.y < 2) drawSelf = false
    }

    this.renderSurface.ctxSaveRestore((ctx) => {
      const path2d = new Path2D()
      let resetTransform = () => {}

      if (elem.node) {
        resetTransform = this.renderSurface.setTransform(elem.renderMatrix)
        if (drawSelf || elem.clip) {
          this.renderSurface.ctxSaveRestore(() =>
            this.elemDrawer.draw(elem, ctx, path2d),
          )
        }
      }

      if (elem.children.length) {
        if (elem.clip) ctx.clip(path2d)
        elem.children.forEach((child) => this.drawElem(child, shouldRender))
      }

      resetTransform()
    })
  }

  private fullRender() {
    this.renderSurface.transformCanvas()

    if (!this.setting.needSliceRender) {
      this.renderTree.sceneRoot.children.forEach((elem) => this.drawElem(elem))
      while (this.fullRenderElemsMinHeap.length) this.fullRenderElemsMinHeap.pop()
      this.setPendingSlices()
      return
    }

    if (!this.fullRenderElemsMinHeap.length) return

    const startTime = performance.now()
    while (performance.now() - startTime <= 15) {
      const elem = this.fullRenderElemsMinHeap.pop()?.elem
      if (elem) this.drawElem(elem)
    }

    this.setPendingSlices()
    if (this.fullRenderElemsMinHeap.length) this.requestRender('nextFullRender')
  }

  @action private setPendingSlices() {
    this.hasPendingSlices = this.fullRenderElemsMinHeap.length > 0
  }

  private patchRender(areas: AABB[]) {
    const intersects = (elem: Elem): boolean => {
      if (elem.hidden) return false

      const bounds =
        this.elemLatestPaintRectMap?.get(elem) ?? elem.estimatedPaintRect
      if (areas.some((area) => AABB.collide(area, bounds))) return true

      return !elem.clip && elem.children.some(intersects)
    }

    this.renderTree.sceneElems.forEach((elem) => {
      this.drawElem(elem, intersects)
    })
  }

  private translate(cur: IXY, prev: IXY) {
    if (this.renderType) return

    const { width, height } = this.bufferCanvas
    if (!width || !height) return

    const delta = XY.of(cur).minus(prev)
    const idealX = delta.x * dpr + this.accumulatedErrorX
    const idealY = delta.y * dpr + this.accumulatedErrorY
    const actualX = round(idealX)
    const actualY = round(idealY)

    this.accumulatedErrorX = idealX - actualX
    this.accumulatedErrorY = idealY - actualY
    if (!actualX && !actualY) return

    this.bufferCtx.clearRect(0, 0, width, height)
    this.bufferCtx.drawImage(this.renderSurface.getCanvas(), actualX, actualY)

    const ctx = this.renderSurface.getMainCtx()
    ctx.save()
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(this.bufferCanvas, 0, 0)

    const stripWidth = Math.min(Math.abs(actualX), width)
    const stripHeight = Math.min(Math.abs(actualY), height)
    const strips = []
    if (stripWidth) {
      const x = actualX > 0 ? 0 : width - stripWidth
      strips.push(new AABB(x, 0, x + stripWidth, height))
    }
    if (stripHeight && stripWidth < width) {
      const x = actualX > 0 ? stripWidth : 0
      const y = actualY > 0 ? 0 : height - stripHeight
      strips.push(new AABB(x, y, x + width - stripWidth, y + stripHeight))
    }

    const path = new Path2D()
    strips.forEach(({ minX, minY, maxX, maxY }) => {
      ctx.clearRect(minX, minY, maxX - minX, maxY - minY)
      path.rect(minX, minY, maxX - minX, maxY - minY)
    })
    ctx.clip(path)
    this.renderSurface.transformCanvas()
    const { a, b, c, d, e: tx, f: ty } = ctx.getTransform()
    const transform = Matrix.of({ a, b, c, d, tx, ty })
    this.patchRender(strips.map((strip) => transform.invertAABB(strip)))
    ctx.restore()
  }

  private partialRender() {
    if (this.renderTree.dirtyElems.size === 0) return

    this.elemLatestPaintRectMap = new Map<Elem, AABB>()
    const dirtyRects: AABB[] = []

    createTraverser<Elem, { visible?: boolean }>({
      enter: (elem) => {
        if (elem.lastPaintRect) dirtyRects.push(elem.lastPaintRect)
        if (elem.hidden) return false

        const latestPaintRect = this.elemDrawer.measurePaintRect(elem)
        this.elemLatestPaintRectMap?.set(elem, latestPaintRect)
        dirtyRects.push(latestPaintRect)
      },
    }).traverse([...this.renderTree.dirtyElems])

    this.renderTree.dirtyElems.clear()
    if (dirtyRects.length === 0) {
      this.elemLatestPaintRectMap = undefined
      return
    }

    const antialiasPadding = 1 / (dpr * this.stageViewport.zoom)
    const dirtyArea = AABB.extend(AABB.merge(dirtyRects), antialiasPadding)
    const ctx = this.renderSurface.getMainCtx()
    ctx.save()
    this.renderSurface.transformCanvas()
    const { minX, minY, maxX, maxY } = dirtyArea
    const path = new Path2D()
    path.rect(minX, minY, maxX - minX, maxY - minY)
    ctx.clip(path)
    ctx.clearRect(minX, minY, maxX - minX, maxY - minY)
    this.patchRender([dirtyArea])
    ctx.restore()
    this.DEV_dirtyArea = dirtyArea
    this.elemLatestPaintRectMap = undefined
  }

  private DEV_showDirtyRect() {
    return this.renderTopCanvas$.hook((ctx) => {
      if (!this.setting.showDirtyRect) return
      if (!this.DEV_dirtyArea) return

      ctx.save()

      const path2d = new Path2D()
      const { minX, minY, maxX, maxY } = this.DEV_dirtyArea
      path2d.rect(minX, minY, maxX - minX, maxY - minY)
      ctx.lineWidth = 2 / this.stageViewport.zoom
      ctx.strokeStyle = rgba(0, 255, 100, 1)
      ctx.stroke(path2d)

      ctx.restore()
    })
  }

  private createRafRequest() {
    type RafCallback = (next: () => void) => void
    const ids: number[] = []
    const request = (callback: RafCallback) => {
      ids.push(requestAnimationFrame(() => callback(() => request(callback))))
    }
    return (callback: RafCallback) => {
      ids.forEach(cancelAnimationFrame)
      ids.length = 0
      return request(callback)
    }
  }
}
