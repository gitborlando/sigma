import autoBind from 'auto-bind'
import { autorun, makeObservable, observable } from 'mobx'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { AABB, type IXY, XY } from '@gitborlando/geo'
import { DocMutator } from 'src/editor/doc/mutator'
import { Matrix } from 'src/editor/geometry'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { Undo } from 'src/editor/action/undo'
import { DocGuards } from 'src/editor/doc/guards'
import { DocHelper } from 'src/editor/doc/helper'
import { YDoc } from 'src/editor/y-adapter/y-doc'

const alignTypes = <const>[
  'alignLeft',
  'alignCenter',
  'alignRight',
  'verticalTop',
  'verticalCenter',
  'verticalBottom',
]

export type IAlignType = (typeof alignTypes)[number]

export class DesignAlign extends Service {
  alignTypes = alignTypes
  @observable canAlign = false

  private toAlignNodes = <S.Node[]>[]
  private aligned = false

  constructor(
    private readonly docHelper = inject(DocHelper),
    private readonly docMutator = inject(DocMutator),
    private readonly yDoc = inject(YDoc),
    private readonly undo = inject(Undo),
    private readonly select = inject(Select),
    private readonly renderTree = inject(RenderTree),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(autorun(this.setup))
  }

  setAlign(align: IAlignType) {
    this.setup()
    this.yDoc.transact(() => {
      this[align]?.(this.getAlignBound())
    })
    if (this.aligned) {
      this.undo.track('state', t('set alignment'))
      this.aligned = false
    }
  }

  private setup() {
    const selectedNodes = this.select.observedSelectedNodes

    if (selectedNodes.length === 0) {
      this.canAlign = false
    } else if (selectedNodes.length > 1) {
      this.toAlignNodes = [...selectedNodes]
      this.canAlign = true
    } else if (selectedNodes.length === 1 && DocGuards.isParent(selectedNodes[0])) {
      this.toAlignNodes = this.docHelper.getChildren(selectedNodes[0])
      this.canAlign = true
    } else this.canAlign = false
  }

  private alignLeft(alignBound: AABB) {
    this.toAlignNodes.forEach((node) => {
      const nodeBound = this.getNodeAABB(node)
      const shift = alignBound.minX - nodeBound.minX
      this.setAlignState(node, XY.$(shift, 0))
    })
  }

  private alignCenter(alignBound: AABB) {
    this.toAlignNodes.forEach((node) => {
      const nodeBound = this.getNodeAABB(node)
      const alignMiddle = (alignBound.maxX - alignBound.minX) / 2 + alignBound.minX
      const nodeMiddle = (nodeBound.maxX - nodeBound.minX) / 2 + nodeBound.minX
      const shift = alignMiddle - nodeMiddle
      this.setAlignState(node, XY.$(shift, 0))
    })
  }

  private alignRight(alignBound: AABB) {
    this.toAlignNodes.forEach((node) => {
      const nodeBound = this.getNodeAABB(node)
      const shift = alignBound.maxX - nodeBound.maxX
      this.setAlignState(node, XY.$(shift, 0))
    })
  }

  private verticalTop(alignBound: AABB) {
    this.toAlignNodes.forEach((node) => {
      const nodeBound = this.getNodeAABB(node)
      const shift = alignBound.minY - nodeBound.minY
      this.setAlignState(node, XY.$(0, shift))
    })
  }

  private verticalCenter(alignBound: AABB) {
    this.toAlignNodes.forEach((node) => {
      const nodeBound = this.getNodeAABB(node)
      const alignMiddle = (alignBound.maxY - alignBound.minY) / 2 + alignBound.minY
      const nodeMiddle = (nodeBound.maxY - nodeBound.minY) / 2 + nodeBound.minY
      const shift = alignMiddle - nodeMiddle
      this.setAlignState(node, XY.$(0, shift))
    })
  }

  private verticalBottom(alignBound: AABB) {
    this.toAlignNodes.forEach((node) => {
      const nodeBound = this.getNodeAABB(node)
      const shift = alignBound.maxY - nodeBound.maxY
      this.setAlignState(node, XY.$(0, shift))
    })
  }

  private setAlignState(node: S.Node, sceneShift: IXY) {
    if (sceneShift.x === 0 && sceneShift.y === 0) return

    const localShift = this.docHelper
      .getAncestorMatrix(node)
      .applyShift(sceneShift, true)
    this.docMutator.setMatrix(node, Matrix.of(node.matrix).shift(localShift).plain())
    this.aligned = true
  }

  private getAlignBound() {
    if (this.toAlignNodes.length > 1) {
      const aabbList = this.toAlignNodes.map((node) => this.getNodeAABB(node))
      return AABB.merge(aabbList)
    }
    if (this.toAlignNodes.length === 1) {
      const [node] = this.toAlignNodes
      return this.getNodeAABB(node)
    }
    return new AABB(0, 0, 0, 0)
  }

  private getNodeAABB(node: S.Node) {
    return this.renderTree.findElem(node.id).aabb
  }
}
