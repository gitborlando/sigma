import autoBind from 'auto-bind'
import { action, makeObservable, observable, reaction, runInAction } from 'mobx'
import { AABB, type IXY, XY, type IRect } from '@gitborlando/geo'
import { Wheeler } from '@gitborlando/toolkit/browser'
import { listen } from '@gitborlando/utils/browser'
import { clamp } from 'es-toolkit'
import { IMatrix, Matrix } from 'src/editor/geometry'
import { RenderSurface } from 'src/editor/render/surface'
import { Select } from 'src/editor/select'
import { Service, inject } from '@gitborlando/di-service'

const createInitBound = () => ({
  left: 0,
  top: 0,
  right: window.innerWidth,
  bottom: window.innerHeight,
  width: window.innerWidth,
  height: window.innerHeight,
})

export class StageViewport extends Service {
  @observable.ref sceneMatrix = Matrix.identity()
  @observable bound = createInitBound()
  @observable safeInsets = { left: 0, top: 0, right: 0, bottom: 0 }

  @observable zoom = 1
  @observable offset = XY.$(0, 0)
  @observable isZooming = false

  @observable sceneAABB = new AABB(0, 0, 0, 0)
  prevSceneAABB = new AABB(0, 0, 0, 0)
  pageSceneMatrix = new Map<ID, IMatrix>()

  private prevSceneMatrix = Matrix.identity()
  private boundAABB = new AABB(0, 0, 0, 0)
  private wheeler = new Wheeler()
  private animationFrame?: number

  constructor(private readonly select = inject(Select)) {
    super()
    autoBind(makeObservable(this))
    this.effect(this.onBoundChange())
    this.effect(this.onMatrixChange())
    this.effect(this.cancelAnimation)
  }

  @action setSafeInsets(insets: StageViewport['safeInsets']) {
    this.safeInsets = insets
  }

  get safeRect() {
    const { left, top, right, bottom } = this.safeInsets
    return {
      left,
      top,
      width: Math.max(1, this.bound.width - left - right),
      height: Math.max(1, this.bound.height - top - bottom),
    }
  }

  get safeCenter() {
    const { left, top, width, height } = this.safeRect
    return XY.$(left + width / 2, top + height / 2)
  }

  toCanvasXY(xy: IXY) {
    return XY.of(xy).minus(XY.leftTop(this.bound))
  }

  toStageXY(xy: IXY) {
    return XY.of(this.toCanvasXY(xy)).minus(this.offset)
  }

  toSceneXY(xy: IXY) {
    return XY.of(this.toStageXY(xy)).divide(this.zoom)
  }

  toSceneShift(xy: IXY) {
    return XY.of(xy).divide(this.zoom)
  }

  toSceneMarquee(marquee: IRect) {
    return {
      ...this.toSceneXY(marquee),
      width: marquee.width / this.zoom,
      height: marquee.height / this.zoom,
    }
  }

  sceneXYToCanvasXY(sceneXY: IXY) {
    return XY.of(sceneXY).multiply(this.zoom).plus(this.offset)
  }

  sceneXYToClientXY(sceneXY: IXY) {
    return this.sceneXYToCanvasXY(sceneXY).plus(XY.leftTop(this.bound))
  }

  inViewport(xy: IXY) {
    const { left, top, right, bottom } = this.bound
    return xy.x > left && xy.x < right && xy.y > top && xy.y < bottom
  }

  getStepByZoom(zoom: number) {
    const steps = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000]
    const base = 50 / zoom
    return steps.find((i) => i >= base) || steps[0]
  }

  updateZoom(newZoom: number, center?: IXY) {
    this.cancelAnimation()
    const deltaZoom = this.limitZoom(newZoom) / this.zoom
    center ||= this.safeCenter

    this.sceneMatrix = Matrix.of(this.sceneMatrix)
      .translate(-center.x, -center.y)
      .scale(deltaZoom, deltaZoom)
      .translate(center.x, center.y)
  }

  animateTo(endMatrix: Matrix, duration = 220) {
    this.cancelAnimation()
    const pageId = this.select.selectPageId
    if (pageId) this.pageSceneMatrix.set(pageId, Matrix.of(endMatrix))

    const startMatrix = this.sceneMatrix
    const endValues = endMatrix.tuple()
    const alreadyThere = startMatrix
      .tuple()
      .every((value, index) => Math.abs(value - endValues[index]) < 1e-3)
    if (duration <= 0 || alreadyThere) {
      this.sceneMatrix = endMatrix
      return
    }

    this.animateBetween(startMatrix, endMatrix, duration)
  }

  private animateBetween(startMatrix: Matrix, endMatrix: Matrix, duration: number) {
    const center = this.safeCenter
    const startCenter = startMatrix.invertXY(center)
    const centerShift = XY.of(endMatrix.invertXY(center)).minus(startCenter)
    const startedAt = performance.now()
    const pageId = this.select.selectPageId

    const nextFrame = (now: number) => {
      this.animationFrame = undefined
      if (pageId !== this.select.selectPageId) return

      const progress = clamp((now - startedAt) / duration, 0, 1)
      if (progress === 1) {
        runInAction(() => (this.sceneMatrix = endMatrix))
        return
      }

      const eased = 1 - (1 - progress) ** 3
      const zoom = startMatrix.a * (endMatrix.a / startMatrix.a) ** eased
      const sceneCenter = XY.of(centerShift).multiplyNum(eased).plus(startCenter)
      const offset = XY.of(center).minus(sceneCenter.multiplyNum(zoom))

      this.animationFrame = requestAnimationFrame(nextFrame)
      runInAction(
        () => (this.sceneMatrix = new Matrix(zoom, 0, 0, zoom, offset.x, offset.y)),
      )
    }
    this.animationFrame = requestAnimationFrame(nextFrame)
  }

  cancelAnimation() {
    if (this.animationFrame === undefined) return

    cancelAnimationFrame(this.animationFrame)
    this.animationFrame = undefined
  }

  limitZoom(zoom: number) {
    return clamp(zoom, 0.015625, 256)
  }

  private deltaYToZoomStep(deltaY: number) {
    return Math.max(0.05, 0.12937973 * Math.log(Math.abs(deltaY)) - 0.33227472)
  }

  private handleWheelZoom = (e: WheelEvent) => {
    e.preventDefault()
    this.cancelAnimation()

    if (!(e.ctrlKey || e.metaKey)) {
      const shift = e.shiftKey
        ? XY.$(-(e.deltaX || e.deltaY), 0)
        : XY.$(-e.deltaX, -e.deltaY)
      this.sceneMatrix = Matrix.of(this.sceneMatrix).shift(shift)
      return
    }

    const sign = Math.sign(e.deltaY)
    const step = this.deltaYToZoomStep(e.deltaY)
    const newZoom = this.zoom / (1 + step) ** sign

    this.updateZoom(newZoom, this.toCanvasXY(XY.client(e)))
  }

  onWheelZoom(renderSurface: RenderSurface) {
    this.effect(
      () => this.wheeler.dispose(),
      this.wheeler.beforeWheel.hook(() => (this.isZooming = true)),
      this.wheeler.duringWheel.hook(({ e }) => this.handleWheelZoom(e)),
      this.wheeler.afterWheel.hook(() => (this.isZooming = false)),
      renderSurface.addEvent('wheel', (event) => {
        event.preventDefault()
        this.cancelAnimation()
        this.wheeler.onWheel(event)
      }),
      listen('wheel', { passive: false, capture: true }, (e) => {
        if (e.ctrlKey || e.metaKey) e.preventDefault()
      }),
    )
  }

  private onMatrixChange() {
    return reaction(
      () => this.sceneMatrix,
      (_, prev) => {
        this.prevSceneMatrix = prev
        this.zoom = this.sceneMatrix.a
        this.offset = XY.from(this.sceneMatrix.tx, this.sceneMatrix.ty)
        this.sceneAABB = this.sceneMatrix.invertAABB(this.boundAABB)
        this.prevSceneAABB = this.prevSceneMatrix.invertAABB(this.boundAABB)

        const pageId = this.select.selectPageId
        if (!pageId || this.animationFrame !== undefined) return

        this.pageSceneMatrix.set(pageId, Matrix.of(this.sceneMatrix))
      },
    )
  }

  private onBoundChange() {
    const setBound = action(() => {
      Object.assign(this.bound, createInitBound())
      this.boundAABB = new AABB(0, 0, this.bound.width, this.bound.height)
      this.sceneAABB = this.sceneMatrix.invertAABB(this.boundAABB)
      this.prevSceneAABB = this.prevSceneMatrix.invertAABB(this.boundAABB)
    })
    setBound()
    return listen('resize', setBound)
  }

  @action switchToPage(pageId: ID | '', options?: { animate?: boolean }) {
    this.cancelAnimation()
    if (!pageId) return

    const cachedMatrix = this.pageSceneMatrix.get(pageId)
    const matrix = cachedMatrix ? Matrix.of(cachedMatrix) : Matrix.identity()
    if (options?.animate) this.animateTo(matrix)
    else this.sceneMatrix = matrix
  }
}
