import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { AABB, Angle, type IXY, XY } from '@gitborlando/geo'
import { iife } from '@gitborlando/utils'
import { listen } from '@gitborlando/utils/browser'
import hotkeys from 'hotkeys-js'
import { computed, makeObservable, observable } from 'mobx'
import { NodeAction } from 'src/editor/action/node'
import { Undo } from 'src/editor/action/undo'
import { DocGuards } from 'src/editor/doc/guards'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { HitTest, IMRect, Matrix, MRect } from 'src/editor/geometry'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import type { Elem } from 'src/editor/render/elem/elem'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { Setting } from 'src/editor/setting'
import { StageCursor } from 'src/editor/stage/cursor'
import { createStageDragger } from 'src/editor/stage/dragger'
import { StageEvent } from 'src/editor/stage/event'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StageViewport } from 'src/editor/stage/viewport'
import { snapGridRoundXY, TRBL } from 'src/editor/utils'
import { YDoc } from 'src/editor/y-adapter/y-doc'

type TransformerAction = 'move' | 'resize' | 'rotate'

interface ResizeResult {
  mrect: MRect
  points?: S.Point[]
}

interface AxisPositionOptions {
  startSelectionMin: number
  startSelectionSize: number
  startNodeMin: number
  startNodeSize: number
  endSelectionMin: number
  endSelectionSize: number
  endNodeSize: number
  flipped: boolean
  fallbackAnchor: number
}

const calculateAxisPosition = ({
  startSelectionMin,
  startSelectionSize,
  startNodeMin,
  startNodeSize,
  endSelectionMin,
  endSelectionSize,
  endNodeSize,
  flipped,
  fallbackAnchor,
}: AxisPositionOptions) => {
  const startFreeSpace = startSelectionSize - startNodeSize
  let anchor =
    Math.abs(startFreeSpace) < 1e-6
      ? fallbackAnchor
      : (startNodeMin - startSelectionMin) / startFreeSpace

  anchor = Math.max(0, Math.min(1, anchor))
  if (flipped) anchor = 1 - anchor

  return endSelectionMin + anchor * (endSelectionSize - endNodeSize)
}

export class StageTransformer extends Service {
  @observable.ref mrect = MRect.identity()
  @observable.ref diffMatrix = Matrix.identity()
  @observable isMoving = false

  @computed get isSingleSelect() {
    return this.select.observedSelectedNodes.length === 1
  }
  @computed get isSelectOneLine() {
    if (this.select.observedSelectedNodes.length !== 1) return false
    return DocGuards.isNode(this.select.observedSelectedNodes[0], 'line')
  }

  private action: TransformerAction = 'move'
  @observable isResizing = false
  @observable isRotating = false
  private keepRatioScale = 1 // 锁定比例节点的统一缩放倍率
  private scaleX = 1 // 选择框横向缩放倍率，用于保留翻转方向
  private scaleY = 1 // 选择框纵向缩放倍率，用于保留翻转方向
  private resizeStartMRect = MRect.identity()
  private resizeDirections: TRBL[] = []

  private stopReleaseCapture?: () => void

  constructor(
    private readonly docHelper = inject(DocHelper),
    private readonly renderTree = inject(RenderTree),
    private readonly elemDrawer = inject(ElemDrawer),
    private readonly undo = inject(Undo),
    private readonly stageViewport = inject(StageViewport),
    private readonly setting = inject(Setting),
    private readonly select = inject(Select),
    private readonly docMutator = inject(DocMutator),
    private readonly nodeAction = inject(NodeAction),
    private readonly stageCursor = inject(StageCursor),
    private readonly stageEvent = inject(StageEvent),
    private readonly stageGuides = inject(StageGuides),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(() => this.stopReleaseCapture?.())
  }

  setup(selectNodes: S.Node[]) {
    if (this.isResizing) return this.mrect
    if (selectNodes.length === 0) return (this.mrect = MRect.identity())

    if (selectNodes.length === 1) {
      const node = selectNodes[0]
      const matrix = this.docHelper.getRootMatrix(node)
      return (this.mrect = MRect.of({ ...node, matrix }))
    }

    const aabbList = selectNodes.map((node) => {
      const matrix = this.docHelper.getRootMatrix(node)
      return MRect.fromRect(node, matrix).aabb
    })
    const rect = AABB.rect(AABB.merge(aabbList))
    this.mrect = MRect.fromRect(rect, Matrix.identity().shift(rect))
    return this.mrect
  }

  /**
   * @param xy sceneXY
   */
  isPointIn(xy: IXY) {
    const { width, height, matrix } = this.mrect
    xy = Matrix.of(matrix).invert().applyXY(xy)
    return HitTest.hitRoundRect(width, height, 0)(xy)
  }

  onMove({ hostEvent, globalXY }: { hostEvent: MouseEvent; globalXY: IXY }) {
    if (this.yDoc.readOnly) return

    this.setup(this.select.getSelectedNodes())
    const { startMRect, startMatrix } = this.onStartTransform()
    let previousMatrix = startMatrix
    let sceneXY = globalXY
    let releaseXY: IXY | undefined
    const startClientXY = XY.client(hostEvent)
    this.stopReleaseCapture?.()
    this.stopReleaseCapture = listen(
      'mouseup',
      { capture: true, once: true },
      (event) => {
        releaseXY = XY.client(event)
      },
    )

    createStageDragger(this.stageViewport)
      .onStart(this.startMove)
      .onMove(({ current, shift }) => {
        if (this.yDoc.readOnly) return

        previousMatrix = this.moveNodes(
          startMRect.aabb,
          startMatrix,
          previousMatrix,
          shift,
        )
        sceneXY = current
        const dropFrame = this.findDropFrame(this.renderTree.sceneRoot, sceneXY)
        this.stageEvent.hintId = dropFrame?.id
      })
      .onDestroy(({ moved, shift }) => {
        this.stopReleaseCapture?.()
        this.stopReleaseCapture = undefined
        if (this.yDoc.readOnly) return this.finishMove(sceneXY, false)
        if (!releaseXY) return this.finishMove(sceneXY, moved)

        const finalShift = this.stageViewport.toSceneShift(
          XY.of(releaseXY).minus(startClientXY),
        )
        if (finalShift.x !== shift.x || finalShift.y !== shift.y) {
          this.moveNodes(startMRect.aabb, startMatrix, previousMatrix, finalShift)
        }
        this.finishMove(
          this.stageViewport.toSceneXY(releaseXY),
          moved || !!(finalShift.x || finalShift.y),
        )
      })
      .start(hostEvent)
  }

  private startMove() {
    const altCopy = hotkeys.alt
    this.undo.beginGesture(t('moved nodes'))
    if (altCopy) {
      try {
        this.nodeAction.altCopy()
      } catch (error) {
        this.stopReleaseCapture?.()
        this.stopReleaseCapture = undefined
        this.onEndTransform()
        this.undo.finishGesture()
        throw error
      }
      this.stageCursor.setCursor('copy').upReset()
      this.cacheSelectedRects()
    }

    this.isMoving = true
  }

  private moveNodes(
    startAABB: AABB,
    startMatrix: Matrix,
    previousMatrix: Matrix,
    shift: IXY,
  ) {
    this.action = 'move'

    const aabb = AABB.shift(AABB.clone(startAABB), shift)
    const disableSnap = hotkeys.ctrl || hotkeys.command
    let snapDelta = this.stageGuides.snapMove(aabb, disableSnap)
    const smartSnap =
      this.stageGuides.alignLines.length || this.stageGuides.spacingGuides.length
    if (!disableSnap && !smartSnap && this.setting.values.snapToGrid) {
      const origin = XY.$(aabb.minX, aabb.minY)
      snapDelta = XY.of(snapGridRoundXY(origin, true)).minus(origin)
    }

    const matrix = Matrix.of(startMatrix).shift(shift).shift(snapDelta)
    this.diffMatrix = Matrix.of(matrix).divide(previousMatrix)
    this.transform()
    this.cacheSelectedRects()
    return matrix
  }

  private finishMove(sceneXY: IXY, moved: boolean) {
    this.stageEvent.hintId = undefined
    this.isMoving = false
    this.onEndTransform()
    if (!moved) return this.undo.finishGesture()

    const dropParent =
      this.findDropFrame(this.renderTree.sceneRoot, sceneXY) ??
      this.select.getSelectedPage()
    const reparented = this.nodeAction.reparentSelectedNodes(dropParent)
    this.undo.finishGesture(
      t(reparented ? 'moved nodes in or out frame' : 'moved nodes'),
    )
  }

  private findDropFrame(elem: Elem, sceneXY: IXY): S.Frame | undefined {
    if (elem.hidden || this.select.selection[elem.id]) return

    const { node } = elem
    if (node?.variant === 'frame') {
      const localXY = Matrix.getLocalXY(sceneXY, elem.globalMatrix)
      if (!this.elemDrawer.isPointInFrame(node, localXY)) return
    }

    for (let i = elem.children.length - 1; i >= 0; i--) {
      const frame = this.findDropFrame(elem.children[i], sceneXY)
      if (frame) return frame
    }
    if (node?.variant === 'frame') return node
  }

  onResize(directions: TRBL[], options?: { e?: MouseEvent; shiftKey?: boolean }) {
    if (this.yDoc.readOnly) return

    this.undo.beginGesture(t('resize nodes'))
    this.isResizing = true
    const { startMRect, startMatrix } = this.onStartTransform()
    const node = this.select.getSelectedNodes()[0]

    if (this.isSelectOneLine) {
      this.resizeLine(node as S.Line, startMRect, directions, options?.e)
      return
    }

    this.resizeStartMRect = startMRect
    this.resizeDirections = [...directions]
    const endMatrix = Matrix.of(startMatrix)

    createStageDragger(this.stageViewport)
      .onMove(({ shift }) => {
        if (this.yDoc.readOnly) return

        this.action = 'resize'
        shift = Matrix.of(startMRect.matrix).applyShift(shift, true)

        const { tx, ty, scaleX, scaleY } = iife(() => {
          const startWidth = startMRect.width
          const startHeight = startMRect.height
          let width = startWidth
          let height = startHeight
          let tx = startMatrix.tx
          let ty = startMatrix.ty
          const shiftX = shift.x
          const shiftY = shift.y
          if (directions.includes('left')) {
            width -= shiftX
            tx += shiftX
          }
          if (directions.includes('top')) {
            height -= shiftY
            ty += shiftY
          }
          if (directions.includes('right')) width += shiftX
          if (directions.includes('bottom')) height += shiftY

          const resizeX = directions.includes('left') || directions.includes('right')
          const resizeY = directions.includes('top') || directions.includes('bottom')
          const rawScaleX = width / startWidth
          const rawScaleY = height / startHeight
          let keepRatioScale = resizeX ? rawScaleX : rawScaleY
          if (resizeX && resizeY) {
            keepRatioScale =
              (width * startWidth + height * startHeight) /
              (startWidth ** 2 + startHeight ** 2)
          }

          const keepRatio =
            options?.shiftKey || (this.isSingleSelect && startMRect.aspectRatio > 0)
          if (keepRatio && startWidth > 0 && startHeight > 0) {
            width = startWidth * keepRatioScale
            height = startHeight * keepRatioScale
            tx = directions.includes('left')
              ? startMatrix.tx + startWidth - width
              : startMatrix.tx + (resizeX ? 0 : (startWidth - width) / 2)
            ty = directions.includes('top')
              ? startMatrix.ty + startHeight - height
              : startMatrix.ty + (resizeY ? 0 : (startHeight - height) / 2)
          }

          const scaleX = width / startWidth
          const scaleY = height / startHeight
          this.keepRatioScale = Math.sqrt(Math.abs(scaleX * scaleY))
          this.scaleX = scaleX
          this.scaleY = scaleY
          return { tx, ty, scaleX, scaleY }
        })

        endMatrix.set({ a: scaleX, d: scaleY, tx, ty })
        this.diffMatrix = Matrix.of(endMatrix).divide(startMatrix)
        this.mrect = MRect.of(startMRect).transform(
          this.diffMatrix,
          this.isSingleSelect,
        )

        this.transform()
      })
      .onDestroy(() => {
        this.onEndTransform()
        this.undo.finishGesture()
      })
      .start(options?.e)
  }

  private resizeLine(
    node: S.Line,
    startMRect: MRect,
    directions: TRBL[],
    e?: MouseEvent,
  ) {
    const [start, end] = startMRect.vertices
    const isMoveStartHandler = directions.includes('left')
    const fixedPoint = isMoveStartHandler ? end : start
    const movingPoint = isMoveStartHandler ? start : end
    const forwardMatrix = this.docHelper.getAncestorMatrix(node)
    const [startPoint, endPoint] = node.points

    createStageDragger(this.stageViewport)
      .onMove(({ shift }) => {
        if (this.yDoc.readOnly) return

        this.action = 'resize'

        const movedPoint = snapGridRoundXY(
          XY.of(movingPoint).plus(shift),
          this.setting.values.snapToGrid,
        )
        const lineStart = isMoveStartHandler ? movedPoint : fixedPoint
        const lineEnd = isMoveStartHandler ? fixedPoint : movedPoint
        const width = XY.distance(lineStart, lineEnd)
        const rotation = Angle.sweep(XY.vector(lineEnd, lineStart))
        const sceneMatrix = Matrix.identity().rotate(rotation).shift(lineStart)
        const matrix = forwardMatrix.invert().append(sceneMatrix).plain()
        const result: ResizeResult = {
          mrect: new MRect(width, 0, matrix),
          points: [
            { ...startPoint, x: 0, y: 0 },
            { ...endPoint, x: width, y: 0 },
          ],
        }

        this.mrect = new MRect(width, 0, sceneMatrix.plain())
        this.applyNodeMRect(node, result.mrect, result.points)
      })
      .onDestroy(() => {
        this.onEndTransform()
        this.undo.finishGesture()
      })
      .start(e)
  }

  onRotate(e: MouseEvent) {
    if (this.yDoc.readOnly) return

    this.undo.beginGesture(t('rotate nodes'))
    this.isRotating = true
    const { startMRect } = this.onStartTransform()
    const { center } = startMRect

    createStageDragger(this.stageViewport)
      .onMove(({ current, start }) => {
        if (this.yDoc.readOnly) return

        this.action = 'rotate'
        this.diffMatrix = this.getRotationDelta(center, current, start)
        this.transform()
      })
      .onDestroy(() => {
        this.onEndTransform()
        this.undo.finishGesture()
      })
      .start(e)
  }

  private getRotationDelta(center: IXY, current: IXY, start: IXY) {
    const rotation = Angle.sweep(
      XY.vector(current, center),
      XY.vector(start, center),
    )
    return Matrix.identity().rotate(rotation, center)
  }

  private mrectCache = new Map<ID, IMRect>()

  private cacheSelectedRects() {
    this.select.getSelectedNodes().forEach((node) => {
      this.mrectCache.set(node.id, MRect.of(node))
    })
  }

  private onStartTransform() {
    this.cacheSelectedRects()
    const startMRect = this.mrect.clone()
    const startMatrix = this.isSingleSelect
      ? Matrix.identity()
      : Matrix.of(startMRect.matrix)
    return { startMRect, startMatrix }
  }

  private onEndTransform() {
    this.stageGuides.clearMoveGuides()
    this.isResizing = false
    this.isRotating = false
    this.mrectCache.clear()
    this.diffMatrix = Matrix.identity()
    this.keepRatioScale = 1
    this.scaleX = 1
    this.scaleY = 1
    this.resizeStartMRect = MRect.identity()
    this.resizeDirections = []
  }

  private transform() {
    this.docMutator.batch(() => {
      this.select.getSelectedNodes().forEach(this.applyToNode)
    })
  }

  private applyToNode(node: S.Node) {
    const mrect = this.mrectCache.get(node.id)
    if (!this.diffMatrix || !mrect) return

    const startMRect = MRect.of(mrect)
    const ancestorsMatrix = this.docHelper.getAncestorMatrix(node)

    if (this.select.selectIds.length === 1 && this.action === 'resize') {
      startMRect.transform(this.diffMatrix, true)
    } else {
      const localDiff = ancestorsMatrix
        .invert()
        .append(this.diffMatrix)
        .append(ancestorsMatrix)
      if (this.action === 'resize' && startMRect.aspectRatio > 0) {
        const startSceneMRect = MRect.of(mrect)
        startSceneMRect.matrix = Matrix.of(mrect.matrix)
          .prepend(ancestorsMatrix)
          .plain()
        const startAABB = startSceneMRect.aabb
        const selectionAABB = this.mrect.aabb
        const nodeScale = Math.min(
          this.keepRatioScale,
          (selectionAABB.maxX - selectionAABB.minX) /
            (startAABB.maxX - startAABB.minX),
          (selectionAABB.maxY - selectionAABB.minY) /
            (startAABB.maxY - startAABB.minY),
        )
        const scaleXSign = Math.sign(this.scaleX)
        const scaleYSign = Math.sign(this.scaleY)
        // 等比缩放节点并保留选择框的翻转方向
        const keepRatioMatrixDiff = Matrix.identity().scale(
          scaleXSign * nodeScale,
          scaleYSign * nodeScale,
        )
        startMRect.transform(keepRatioMatrixDiff, true)
        const selectionStartAABB = this.resizeStartMRect.aabb
        const resizedSceneMRect = MRect.of(startMRect)
        resizedSceneMRect.matrix = Matrix.of(startMRect.matrix)
          .prepend(ancestorsMatrix)
          .plain()
        const resizedAABB = resizedSceneMRect.aabb
        const newX = calculateAxisPosition({
          startSelectionMin: selectionStartAABB.minX,
          startSelectionSize: selectionStartAABB.maxX - selectionStartAABB.minX,
          startNodeMin: startAABB.minX,
          startNodeSize: startAABB.maxX - startAABB.minX,
          endSelectionMin: selectionAABB.minX,
          endSelectionSize: selectionAABB.maxX - selectionAABB.minX,
          endNodeSize: resizedAABB.maxX - resizedAABB.minX,
          flipped: this.scaleX < 0,
          fallbackAnchor: this.resizeDirections.includes('left')
            ? 1
            : this.resizeDirections.includes('right')
              ? 0
              : 0.5,
        })
        const newY = calculateAxisPosition({
          startSelectionMin: selectionStartAABB.minY,
          startSelectionSize: selectionStartAABB.maxY - selectionStartAABB.minY,
          startNodeMin: startAABB.minY,
          startNodeSize: startAABB.maxY - startAABB.minY,
          endSelectionMin: selectionAABB.minY,
          endSelectionSize: selectionAABB.maxY - selectionAABB.minY,
          endNodeSize: resizedAABB.maxY - resizedAABB.minY,
          flipped: this.scaleY < 0,
          fallbackAnchor: this.resizeDirections.includes('top')
            ? 1
            : this.resizeDirections.includes('bottom')
              ? 0
              : 0.5,
        })
        const sceneShift = XY.$(newX - resizedAABB.minX, newY - resizedAABB.minY)
        startMRect.shift(Matrix.of(ancestorsMatrix).applyShift(sceneShift, true))
      } else {
        startMRect.transform(localDiff)
      }
    }

    this.applyNodeMRect(node, startMRect)
  }

  private applyNodeMRect(node: S.Node, mrect: MRect, points?: S.Point[]) {
    const { width, height, matrix } = mrect
    this.docMutator.setNodeGeometry(node, { width, height, matrix, points })
  }
}
