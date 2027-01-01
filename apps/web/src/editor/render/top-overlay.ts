import { Service, inject } from '@gitborlando/di-service'
import { XY } from '@gitborlando/geo'
import { comparer, reaction, toJS } from 'mobx'
import { type GuideColors, GuideRenderer } from 'src/editor/render/draw-guides'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { RenderPipeline } from 'src/editor/render/pipeline'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageEvent } from 'src/editor/stage/event'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StageSelect } from 'src/editor/stage/interact/select'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageTransformer } from 'src/editor/stage/transformer'
import { StageViewport } from 'src/editor/stage/viewport'
import { snapHalfPixel } from 'src/editor/utils'
import { YAware } from 'src/editor/y-adapter/y-aware'
import { readCssColor, rgbToRgba } from 'src/shared/color'

const tickSize = 4
const tickTextGap = 2

type RulerTicks = {
  origin: number
  zoom: number
  start: number
  end: number
  step: number
}

export class TopOverlay extends Service {
  private outlineColor!: string
  private marqueeFill!: string
  private rulerColor!: string
  private gridColor!: string
  private guideColors!: GuideColors

  constructor(
    private readonly renderPipeline = inject(RenderPipeline),
    private readonly renderTree = inject(RenderTree),
    private readonly elemDrawer = inject(ElemDrawer),
    private readonly stageViewport = inject(StageViewport),
    private readonly stageEvent = inject(StageEvent),
    private readonly stageSelect = inject(StageSelect),
    private readonly stageTransformer = inject(StageTransformer),
    private readonly stageGuides = inject(StageGuides),
    private readonly select = inject(Select),
    private readonly yAware = inject(YAware),
    private readonly stageTextEditor = inject(StageTextEditor),
    private readonly stagePen = inject(StagePen),
  ) {
    super()
  }

  onCanvasInited() {
    this.outlineColor = readCssColor('--accent', '#554cf2')
    this.marqueeFill = rgbToRgba(this.outlineColor, 0.08)
    this.rulerColor = readCssColor('--canvas-ruler', '#9f9f9f')
    this.gridColor = readCssColor('--canvas-grid', '#cccccc')
    this.guideColors = {
      lineColor: readCssColor('--canvas-guide', '#ff3b5c'),
      labelTextColor: readCssColor('--bg-surface', '#ffffff'),
    }

    const requestRender = this.renderPipeline.requestRenderTopCanvas
    this.effect(
      this.renderPipeline.renderTopCanvas$.hook(this.draw),
      reaction(this.getOverlayState, requestRender, {
        equals: comparer.structural,
        fireImmediately: true,
      }),
    )
  }

  private getOverlayState = () => ({
    pageId: this.select.selectPageId,
    editingPathId: this.stagePen.editingNodeId,
    selection: this.select.selectIds,
    hoverId: this.stageEvent.hoverId,
    hintId: this.stageEvent.hintId,
    moving: this.stageTransformer.isMoving,
    marquee: { ...this.stageSelect.marquee },
    collaborators: this.getCollaboratorSelections(),
    alignLines: this.stageGuides.alignLines,
    spacingGuides: this.stageGuides.spacingGuides,
    measureGuides: this.stageGuides.measureGuides,
    measureExtensions: this.stageGuides.measureExtensions,
  })

  private getCollaboratorSelections() {
    return Object.entries(this.yAware.others)
      .filter(([, other]) => other.selectPageId === this.select.selectPageId)
      .map(([clientId, other]) => ({
        color: this.yAware.getClientColor(clientId),
        selection: toJS(other.selection),
      }))
  }

  private draw = (ctx: CanvasRenderingContext2D) => {
    const { sceneMatrix } = this.stageViewport

    ctx.save()
    ctx.transform(...sceneMatrix.invert().tuple())
    this.drawGrid(ctx)
    ctx.restore()

    this.drawOutlines(ctx)
    this.drawMarquee(ctx)

    ctx.save()
    ctx.transform(...sceneMatrix.invert().tuple())
    const { alignLines, spacingGuides, measureGuides, measureExtensions } =
      this.stageGuides
    GuideRenderer.draw(
      ctx,
      (position, axis) =>
        position * sceneMatrix.a + (axis === 'x' ? sceneMatrix.tx : sceneMatrix.ty),
      [...alignLines, ...measureExtensions],
      [...spacingGuides, ...measureGuides],
      this.guideColors,
    )
    this.drawRuler(ctx, 'x')
    this.drawRuler(ctx, 'y')
    ctx.restore()
  }

  private drawGrid(ctx: CanvasRenderingContext2D) {
    const { sceneAABB, sceneMatrix, bound, zoom } = this.stageViewport
    if (zoom < 8) return

    ctx.beginPath()
    for (let x = Math.ceil(sceneAABB.minX); x <= sceneAABB.maxX; x++) {
      const screenX = snapHalfPixel(x * zoom + sceneMatrix.tx)
      ctx.moveTo(screenX, 0)
      ctx.lineTo(screenX, bound.height)
    }
    for (let y = Math.ceil(sceneAABB.minY); y <= sceneAABB.maxY; y++) {
      const screenY = snapHalfPixel(y * zoom + sceneMatrix.ty)
      ctx.moveTo(0, screenY)
      ctx.lineTo(bound.width, screenY)
    }
    ctx.lineWidth = 1
    ctx.strokeStyle = rgbToRgba(
      this.gridColor,
      0.08 + 0.25 * Math.min(1, (zoom - 8) / 4),
    )
    ctx.stroke()
  }

  private drawOutlines(ctx: CanvasRenderingContext2D) {
    const { zoom, sceneAABB } = this.stageViewport
    for (const [id, { color, width }] of this.getOutlines()) {
      if (
        id === this.stageTextEditor.editingNodeId ||
        id === this.stagePen.editingNodeId
      )
        continue

      const elem = this.renderTree.elements.get(id)
      if (!elem?.getVisible(sceneAABB)) continue
      this.elemDrawer.drawOutline(elem, ctx, color, width / zoom)
    }
  }

  private getOutlines() {
    const { outlineColor } = this
    const outlines = new Map<ID, { color: string; width: number }>()
    const { hoverId, hintId } = this.stageEvent

    if (!this.stageTransformer.isMoving) {
      for (const { color, selection } of this.getCollaboratorSelections()) {
        for (const [id, selected] of Object.entries(selection || {})) {
          if (selected) outlines.set(id, { color, width: 1 })
        }
      }
      if (hoverId) outlines.set(hoverId, { color: outlineColor, width: 2 })
      for (const id of this.select.selectIds) {
        outlines.set(id, { color: outlineColor, width: 1 })
      }
    }
    if (hintId) outlines.set(hintId, { color: outlineColor, width: 2 })
    return outlines
  }

  private drawMarquee(ctx: CanvasRenderingContext2D) {
    const { x, y, width, height } = this.stageSelect.marquee
    if (width <= 0 || height <= 0) return

    ctx.fillStyle = this.marqueeFill
    ctx.fillRect(x, y, width, height)
    ctx.lineWidth = 1 / this.stageViewport.zoom
    ctx.strokeStyle = this.outlineColor
    ctx.strokeRect(x, y, width, height)
  }

  private getDatumXY() {
    const { selectIds } = this.select
    if (!selectIds.length) return XY.$(0, 0)

    const { elements, sceneRoot } = this.renderTree
    const parent = elements.get(selectIds[0])?.parent
    if (!parent || parent === sceneRoot) return XY.$(0, 0)

    for (let i = 1; i < selectIds.length; i++) {
      if (elements.get(selectIds[i])?.parent !== parent) return XY.$(0, 0)
    }
    return XY.$(parent.aabb.minX, parent.aabb.minY)
  }

  private drawRuler(ctx: CanvasRenderingContext2D, axis: 'x' | 'y') {
    const { zoom, offset, bound } = this.stageViewport
    const length = axis === 'x' ? bound.width : bound.height
    const origin = offset[axis] + this.getDatumXY()[axis]
    const step = this.stageViewport.getStepByZoom(zoom)
    const start = Math.round(-origin / zoom / step) * step
    const end = Math.round((length - origin) / zoom / step) * step

    ctx.save()
    if (axis === 'y') ctx.rotate(-Math.PI / 2)
    ctx.beginPath()
    ctx.font = '10px Arial'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillStyle = ctx.strokeStyle = this.rulerColor
    ctx.lineWidth = 1
    this.drawTicks(ctx, axis === 'y' ? -1 : 1, { origin, zoom, start, end, step })
    ctx.stroke()
    ctx.restore()
  }

  private drawTicks(
    ctx: CanvasRenderingContext2D,
    direction: number,
    { origin, zoom, start, end, step }: RulerTicks,
  ) {
    for (let value = start; value <= end; value += step) {
      const tickX = direction * snapHalfPixel(value * zoom + origin)
      ctx.moveTo(tickX, 0)
      ctx.lineTo(tickX, tickSize)
      ctx.fillText(String(value), tickX, tickSize + tickTextGap)
    }
  }
}
