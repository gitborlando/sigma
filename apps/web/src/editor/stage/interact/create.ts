import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { Angle, IRect, type IXY, XY } from '@gitborlando/geo'
import type { DragData } from '@gitborlando/toolkit/browser'
import { clone } from '@gitborlando/utils'
import { action, makeObservable, observable } from 'mobx'
import { SelectAction } from 'src/editor/action/select'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocFinder } from 'src/editor/doc/finder'
import { DocGuards } from '@sigma/doc-core'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { createLine, Matrix, MRect } from 'src/editor/geometry'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { Setting } from 'src/editor/setting'
import { StageCursor } from 'src/editor/stage/cursor'
import { createStageDragger } from 'src/editor/stage/dragger'
import { StageEvent } from 'src/editor/stage/event'
import { StageViewport } from 'src/editor/stage/viewport'
import { snapGridRoundRect, snapGridRoundXY } from 'src/editor/utils'
import { YDoc } from 'src/editor/y-adapter/y-doc'

const shapeTypes = ['rect', 'ellipse', 'line'] as const
const createTypes = ['frame', ...shapeTypes, 'text'] as const
export type IStageCreateType = (typeof createTypes)[number]

const defaultCreateSize = 100

export class StageCreate extends Service {
  createTypes = createTypes
  readonly shapeTypes = shapeTypes
  @observable lastShape: (typeof shapeTypes)[number] = 'rect'
  @observable createType: IStageCreateType = 'frame'

  private node!: S.Node
  private parent!: S.Parent

  constructor(
    private readonly docFinder = inject(DocFinder),
    private readonly docHelper = inject(DocHelper),
    private readonly renderTree = inject(RenderTree),
    private readonly stageEvent = inject(StageEvent),
    private readonly stageCursor = inject(StageCursor),
    private readonly docMutator = inject(DocMutator),
    private readonly undo = inject(Undo),
    private readonly docCreator = inject(DocCreator),
    private readonly select = inject(Select),
    private readonly stageViewport = inject(StageViewport),
    private readonly setting = inject(Setting),
    private readonly selectAction = inject(SelectAction),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  @action setCreateType(type: IStageCreateType) {
    this.createType = type
    if (type !== 'frame' && type !== 'text') this.lastShape = type
  }

  startInteract(onFinish?: () => void) {
    let active = true
    const finish = () => {
      if (active) onFinish?.()
    }
    const disposer = this.renderTree.sceneRoot.addEvent('mousedown', () =>
      this.create(finish),
    )
    this.stageCursor.setCursor('add').lock()

    return () => {
      active = false
      disposer()
      this.stageCursor.unlock().setCursor('select')
    }
  }

  private create(onFinish: () => void) {
    if (this.yDoc.readOnly) return onFinish()

    createStageDragger(this.stageViewport)
      .onStart(this.onCreateStart)
      .onMove(this.onCreateMove)
      .onDestroy(({ moved }) => this.onCreateEnd(moved, onFinish))
      .start()
  }

  private onCreateStart(dragData: DragData) {
    const size = 0.01 / this.stageViewport.zoom

    dragData = clone(dragData)
    dragData.current = XY.of(dragData.start).plusNum(size)
    dragData.marquee.width = size
    dragData.marquee.height = size

    this.parent = this.findParent()
    this.node = this.createNode(dragData)

    this.undo.beginGesture(t('create node'))
    this.docMutator.insertNodes(this.parent.id, [this.node])

    this.selectAction.onCreateSelect(this.node.id)
    this.stageEvent.disablePointEvent()

    if (this.createType === 'line') {
      this.stageCursor.setCursor('move').lock().upReset()
    }
  }

  private onCreateMove(dragData: DragData) {
    this.updateNodeMRect(this.node, this.calcCreateMRect(dragData))
  }

  private onCreateEnd(moved: boolean, onFinish: () => void) {
    if (!moved) this.updateNodeMRect(this.node, this.calcDefaultMRect())
    this.undo.finishGesture()
    onFinish()
  }

  private createNode(dragData: DragData) {
    const length = XY.distance(dragData.current, dragData.start)
    const mrect = this.calcCreateMRect(dragData)
    const node = this.docCreator[this.createType]({
      name: this.docCreator.createNodeName(this.createType),
      ...mrect.plain(),
      ...(this.createType === 'line' && { width: length }),
    })

    return node
  }

  private calcCreateMRect({ marquee, current, start }: DragData) {
    if (this.createType === 'line') {
      return this.calcLineMRect(current, start)
    }
    return this.calcNodeMRect(marquee)
  }

  private calcDefaultMRect() {
    const height = this.createType === 'line' ? 0 : defaultCreateSize
    return new MRect(defaultCreateSize, height, this.node.matrix)
  }

  private calcNodeMRect(rect: IRect) {
    const snapRect = snapGridRoundRect(rect, this.setting.values.snapToGrid)
    const matrix = this.prependParentMatrix(Matrix.identity().shift(snapRect))

    return MRect.fromRect(snapRect, matrix)
  }

  private calcLineMRect(current: IXY, start: IXY) {
    current = snapGridRoundXY(current, this.setting.values.snapToGrid)
    start = snapGridRoundXY(start, this.setting.values.snapToGrid)

    const width = XY.distance(current, start)
    const rotation = Angle.sweep(XY.vector(current, start))
    const matrix = this.prependParentMatrix(
      Matrix.identity().rotate(rotation).shift(start),
    )

    return new MRect(width, 0, matrix)
  }

  private prependParentMatrix(matrix: Matrix) {
    if (DocGuards.isPage(this.parent)) return matrix.plain()
    const parentWorldMatrix = this.docHelper.getWorldRenderMatrix(this.parent)
    return Matrix.getLocal(matrix, parentWorldMatrix).plain()
  }

  private updateNodeMRect(node: S.Node, mrect: MRect) {
    if (this.yDoc.readOnly) return

    this.docMutator.setNodeGeometry(node, {
      ...mrect.plain(),
      points: this.createNodePoints(node, mrect),
    })
  }

  private createNodePoints(node: S.Node, mrect: MRect) {
    if (DocGuards.isNode(node, 'line')) {
      return createLine(XY.$(0, 0), mrect.width)
    }
  }

  private findParent() {
    const frame = this.stageEvent.hitSceneElems.find((elem) =>
      DocGuards.isNode(elem.node, 'frame'),
    )
    if (frame) return this.docFinder.findParent(frame.id)
    return this.select.getSelectedPage()
  }
}
