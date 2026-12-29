import { type IXY, XY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { action, makeObservable, observable } from 'mobx'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { Signal } from '@gitborlando/signal'
import { Disposer } from '@gitborlando/toolkit/disposer'
import { listen } from '@gitborlando/utils/browser'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocGuards } from 'src/editor/doc/guards'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { Matrix } from 'src/editor/geometry'
import { mapVectorPoint, normalizeVectorPath } from 'src/editor/geometry/path'
import { RenderSurface } from 'src/editor/render/surface'
import { Select } from 'src/editor/select'
import { StageCursor } from 'src/editor/stage/cursor'
import { isStageOverlayEvent } from 'src/editor/stage/overlay-event'
import {
  constrainPenAngle,
  movePenAnchor,
  penAnchorHandles,
  reflectPenHandle,
  removePenAnchor,
} from 'src/editor/stage/interact/pen-points'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'

const closeDistance = 8
const dragDistance = 3

export class StagePen extends Service {
  @observable editingNodeId = ''
  @observable selectedPointIndex = -1
  @observable.ref draftPoints: S.Point[] = []
  @observable.ref hoverSceneXY?: IXY
  @observable snapToFirst = false
  @observable drawing = false
  @observable private drawingAnchor = false

  readonly finishDrawing$ = Signal.create<void>()
  private parentId = ''
  private originalPoints?: S.Point[]
  private stopDrag?: () => void

  constructor(
    private readonly docCreator = inject(DocCreator),
    private readonly docHelper = inject(DocHelper),
    private readonly docMutator = inject(DocMutator),
    private readonly renderSurface = inject(RenderSurface),
    private readonly select = inject(Select),
    private readonly stageCursor = inject(StageCursor),
    private readonly stageViewport = inject(StageViewport),
    private readonly undo = inject(Undo),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(() => this.stopDrag?.())
  }

  get isActive() {
    return this.drawing || !!this.editingNodeId
  }

  get rubberBand() {
    const last = this.draftPoints.at(-1)
    if (this.drawingAnchor || !last || !this.hoverSceneXY) return []

    const first = this.draftPoints[0]
    return [
      last,
      {
        ...last,
        ...this.hoverSceneXY,
        isStart: false,
        isEnd: false,
        in: this.snapToFirst ? first.in : undefined,
        out: undefined,
      },
    ]
  }

  @action startDrawing(findParent: (event: MouseEvent) => S.Parent) {
    if (!this.drawing) {
      this.commitEdit()
      this.select.clearSelect()
      this.drawing = true
    }

    this.stageCursor.setCursor('add')
    return Disposer.combine(
      this.renderSurface.addEvent('mousedown', (event) =>
        this.onDrawDown(event, findParent),
      ),
      this.renderSurface.addEvent('mousemove', this.onDrawMove),
      this.renderSurface.addEvent('mouseleave', this.clearHover),
      this.renderSurface.addEvent('dblclick', (event) => {
        if (!isStageOverlayEvent(event)) this.finishDrawing()
      }),
      () => {
        this.stopDrag?.()
        this.clearHover()
        this.stageCursor.unlock().setCursor('select')
      },
    )
  }

  @action leaveTool() {
    if (this.drawing) this.finishDrawing(false)
    else this.commitEdit()
  }

  commitActiveEdit() {
    if (this.drawing) this.finishDrawing(undefined, false)
    else if (this.editingNodeId) this.commitEdit()
  }

  @action cancelIfMissing(isValid: (id: string) => boolean) {
    if (this.editingNodeId && !isValid(this.editingNodeId)) {
      this.resetDraft()
      this.editingNodeId = ''
    }
    if (!this.drawing || !this.parentId) return
    if (this.parentId === this.select.selectPageId || isValid(this.parentId)) return

    this.resetDraft()
    this.drawing = false
    this.finishDrawing$.dispatch()
  }

  private pointerScene(event: MouseEvent) {
    return this.stageViewport.toSceneXY(XY.client(event))
  }

  @action private clearHover() {
    this.hoverSceneXY = undefined
    this.snapToFirst = false
  }

  @action private onDrawMove(event: MouseEvent) {
    if (this.drawingAnchor || isStageOverlayEvent(event)) return

    const position = this.pointerScene(event)
    const first = this.draftPoints[0]
    const last = this.draftPoints.at(-1)
    this.snapToFirst =
      !!first &&
      this.draftPoints.length >= 2 &&
      XY.distance(first, position) * this.stageViewport.zoom <= closeDistance

    this.hoverSceneXY = position
    if (this.snapToFirst) this.hoverSceneXY = { x: first.x, y: first.y }
    else if (event.shiftKey && last && !last.out)
      this.hoverSceneXY = constrainPenAngle(last, position)
  }

  @action private onDrawDown(
    event: MouseEvent,
    findParent: (event: MouseEvent) => S.Parent,
  ) {
    if (event.button !== 0 || isStageOverlayEvent(event) || this.drawingAnchor)
      return
    if (event.detail > 1) return

    this.onDrawMove(event)
    const position = this.hoverSceneXY!
    const closing = this.snapToFirst
    const index = this.draftPoints.length
    if (index === 0) this.parentId = findParent(event).id

    const anchor = this.docCreator.point({
      ...position,
      isStart: index === 0,
      isEnd: closing,
      symmetric: 'complete',
    })
    this.draftPoints = [...this.draftPoints, anchor]
    this.selectedPointIndex = index
    this.drawingAnchor = true
    this.dragMouse(
      (move) => this.pullNewHandles(anchor, move, event, closing),
      () => {
        this.drawingAnchor = false
        if (closing) this.finishDrawing()
      },
    )
  }

  @action private pullNewHandles(
    anchor: S.Point,
    event: MouseEvent,
    down: MouseEvent,
    closing: boolean,
  ) {
    if (
      XY.distance(XY.client(event), XY.client(down)) <= dragDistance &&
      !this.draftPoints.at(-1)?.in
    )
      return

    const position = this.pointerScene(event)
    const out = event.shiftKey ? constrainPenAngle(anchor, position) : position
    const incoming = reflectPenHandle(anchor, out)
    const points = this.draftPoints.slice(0, -1)
    if (closing) points[0] = { ...points[0], out }

    this.draftPoints = [
      ...points,
      { ...anchor, in: incoming, ...(!closing && { out }) },
    ]
  }

  @action private finishDrawing(returnToSelect = true, selectNode = true) {
    const points = this.draftPoints
    const parent = this.yDoc.doc.graphs[this.parentId]
    this.resetDraft()
    this.drawing = false

    if (points.length >= 2 && parent && DocGuards.isParent(parent)) {
      const node = this.makePath(points, parent)
      this.yDoc.transact(() => {
        this.docMutator.insertNodes(parent.id, [node])
        if (selectNode) this.select.replaceSelection({ [node.id]: true })
      })
      this.undo.track('all', t('create path'))
    }
    if (returnToSelect) this.finishDrawing$.dispatch()
  }

  private makePath(points: S.Point[], parent: S.Parent) {
    const { x, y, ...geometry } = normalizeVectorPath(points)
    const matrix = Matrix.identity().translate(x, y)
    if (parent.type === 'node')
      matrix.prepend(this.docHelper.getWorldRenderMatrix(parent).invert())

    return this.docCreator.path({
      ...geometry,
      matrix: matrix.plain(),
      name: this.docCreator.createNodeName('path'),
      fills: points.at(-1)?.isEnd
        ? [this.docCreator.fillColor('rgb(210, 224, 255)')]
        : [],
      stroke: this.docCreator.solidStroke('rgb(32, 45, 68)', 2),
    })
  }

  @action startEdit(nodeId: ID) {
    const node = this.yDoc.doc.graphs[nodeId]
    if (
      nodeId === this.editingNodeId ||
      node?.type !== 'node' ||
      node.variant !== 'path'
    )
      return

    this.commitEdit()
    const matrix = this.docHelper.getWorldRenderMatrix(node)
    if (!Number.isFinite(matrix.invert().a)) return

    this.draftPoints = node.points.map((anchor) =>
      mapVectorPoint(anchor, matrix.applyXY),
    )
    this.originalPoints = this.draftPoints
    this.editingNodeId = nodeId
  }

  @action commitEdit() {
    if (!this.editingNodeId) return

    const node = this.yDoc.doc.graphs[this.editingNodeId]
    const changed = this.draftPoints !== this.originalPoints
    const points = this.draftPoints
    this.resetDraft()
    this.editingNodeId = ''

    if (!changed || node?.type !== 'node' || node.variant !== 'path') return
    const patch = this.editGeometry(node, points)
    this.yDoc.transact(() => {
      this.yDoc.set<S.Path>([GRAPHS, node.id, 'points'], patch.points)
      this.yDoc.set<S.Path>([GRAPHS, node.id, 'width'], patch.width)
      this.yDoc.set<S.Path>([GRAPHS, node.id, 'height'], patch.height)
      this.docMutator.setMatrix(node, patch.matrix)
    })
    this.undo.track('state', t('edit path'))
  }

  private editGeometry(node: S.Path, points: S.Point[]) {
    const world = this.docHelper.getWorldRenderMatrix(node)
    const inverse = world.invert()
    const local = points.map((anchor) => mapVectorPoint(anchor, inverse.applyXY))
    const { x, y, ...geometry } = normalizeVectorPath(local)
    const matrix = world.append(Matrix.identity().translate(x, y))
    matrix.prepend(this.docHelper.getAncestorMatrix(node).invert())

    // Rendering appends the size-dependent flip; remove it from the stored matrix.
    const flip = {
      a: node.flip & 1 ? -1 : 1,
      b: 0,
      c: 0,
      d: node.flip & 2 ? -1 : 1,
      tx: node.flip & 1 ? geometry.width : 0,
      ty: node.flip & 2 ? geometry.height : 0,
    }
    return { ...geometry, matrix: matrix.append(flip).plain() }
  }

  @action dragEditPoint(event: MouseEvent, index: number, side?: 'in' | 'out') {
    if (event.button !== 0 || !this.editingNodeId) return
    event.preventDefault()
    this.selectedPointIndex = index

    const points = this.draftPoints
    const handles = penAnchorHandles(points, index)!
    const origin = this.pointerScene(event)
    const handle = side === 'in' ? handles.incoming : handles.outgoing
    const start = side ? handle! : handles.anchor
    this.dragMouse((move) => {
      const pointer = this.pointerScene(move)
      const position = {
        x: start.x + pointer.x - origin.x,
        y: start.y + pointer.y - origin.y,
      }
      if (side) this.moveEditHandle(points, index, side, position, move.altKey)
      else this.draftPoints = movePenAnchor(points, index, position)
    })
  }

  private moveEditHandle(
    points: S.Point[],
    index: number,
    side: 'in' | 'out',
    position: IXY,
    alt: boolean,
  ) {
    const { anchor, incomingIndex } = penAnchorHandles(points, index)!
    const symmetric = alt ? 'none' : anchor.symmetric
    const updated = [...points]
    updated[index] = { ...anchor, symmetric }

    const handleIndex = side === 'in' ? incomingIndex : index
    const oppositeIndex = side === 'in' ? index : incomingIndex
    const opposite = side === 'in' ? 'out' : 'in'
    updated[handleIndex] = { ...updated[handleIndex], [side]: position }
    if (symmetric !== 'none') {
      updated[oppositeIndex] = {
        ...updated[oppositeIndex],
        [opposite]: reflectPenHandle(anchor, position),
      }
    }
    this.draftPoints = updated
  }

  @action onKeyDown(event: KeyboardEvent) {
    if (!this.isActive || event.ctrlKey || event.metaKey || event.altKey)
      return false
    const { key } = event
    if (key === 'Enter' || key === 'Escape') {
      if (this.editingNodeId) this.commitEdit()
      else this.finishDrawing()
    } else if (key === 'Backspace' || key === 'Delete') {
      this.stopDrag?.()
      if (this.editingNodeId && this.selectedPointIndex >= 0) {
        const remaining = removePenAnchor(this.draftPoints, this.selectedPointIndex)
        if (remaining !== this.draftPoints) {
          this.draftPoints = remaining
          this.selectedPointIndex = -1
        }
      } else if (this.drawing && key === 'Backspace') {
        this.draftPoints = this.draftPoints.slice(0, -1)
        this.selectedPointIndex = this.draftPoints.length - 1
        this.clearHover()
      }
    } else return false

    return true
  }

  private dragMouse(move: (event: MouseEvent) => void, finish?: () => void) {
    this.stopDrag?.()
    const end = action(() => {
      this.stopDrag?.()
      finish?.()
    })
    this.stopDrag = Disposer.combine(
      listen('mousemove', action(move)),
      listen('mouseup', (event) => {
        if (event.button === 0) end()
      }),
      listen('blur', end),
      () => {
        this.stopDrag = undefined
        this.drawingAnchor = false
      },
    )
  }

  private resetDraft() {
    this.stopDrag?.()
    this.clearHover()
    this.draftPoints = []
    this.originalPoints = undefined
    this.selectedPointIndex = -1
    this.parentId = ''
  }
}
