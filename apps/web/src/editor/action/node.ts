import { AABB, type IXY, XY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { computed, makeObservable, observable } from 'mobx'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { firstOne, objKeys } from '@gitborlando/utils'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocFinder } from 'src/editor/doc/finder'
import { DocGuards } from 'src/editor/doc/guards'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { createGraphTraverse } from 'src/editor/doc/traverse'
import { Matrix, MRect } from 'src/editor/geometry'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import type { Elem } from 'src/editor/render/elem/elem'
import { RenderTree } from 'src/editor/render/tree'
import { Select, type Selection } from 'src/editor/select'
import { StageEvent } from 'src/editor/stage/event'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'
import { DocIndex } from 'src/editor/doc/doc-index'

type SelectedBranch = { node: S.Node; ancestors: S.Parent[]; paintOrder: number[] }

export class NodeAction extends Service {
  @observable renamingNodeId = ''

  constructor(
    private readonly docFinder = inject(DocFinder),
    private readonly docHelper = inject(DocHelper),
    private readonly docMutator = inject(DocMutator),
    private readonly select = inject(Select),
    private readonly yDoc = inject(YDoc),
    private readonly undo = inject(Undo),
    private readonly docCreator = inject(DocCreator),
    private readonly renderTree = inject(RenderTree),
    private readonly elemDrawer = inject(ElemDrawer),
    private readonly stageEvent = inject(StageEvent),
    private readonly docIndex = inject(DocIndex),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  @computed get datumXY() {
    return this.getDatumXY()
  }

  renameNode(id: string, name: string) {
    this.yDoc.transact(() => {
      this.yDoc.set<S.Node>([GRAPHS, id, 'name'], name)
    })
    this.renamingNodeId = ''

    this.undo.track('state', t('rename node'))
  }

  selectAllNodes() {
    const selectIds = this.docIndex
      .childIds(this.select.getSelectedPage().id)
      .map((id) => [id, true])
    const selection = Object.fromEntries(selectIds)
    this.select.replaceSelection(selection)

    this.undo.track('client', t('select all nodes'))
  }

  deleteSelectedNodes() {
    const traverse = createGraphTraverse({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      leave: ({ graph, parent }) => {
        if (!parent || !DocGuards.isNode(graph)) return
        this.docMutator.deleteNodeIds([graph.id])
      },
    })

    this.yDoc.transact(() => {
      traverse(this.select.selectIds)
      this.select.clearSelect()
    })

    this.undo.track('all', t('delete nodes'))
  }

  copiedIds = <ID[]>[]

  copySelectedNodes() {
    this.copiedIds = [...this.select.selectIds]
  }

  pasteNodes() {
    const graphs = this.yDoc.doc.graphs
    const ids = this.copiedIds.filter((id) => Object.hasOwn(graphs, id))
    if (!ids.length) return

    let newSelection = <Selection>{}

    this.yDoc.transact(() => {
      newSelection = this.docMutator.cloneNodes(ids)
    })
    this.select.replaceSelection(newSelection)

    this.undo.track('all', `${t('paste nodes')}: ${objKeys(newSelection).length}`)
  }

  reHierarchySelectedNode(type: 'up' | 'down' | 'top' | 'bottom') {
    this.yDoc.transact(() => {
      const groups = new Map<string, S.Node[]>()
      for (const node of this.select.getSelectedNodes()) {
        const parentId = node.belong.parentId
        const group = groups.get(parentId) ?? []
        group.push(node)
        groups.set(parentId, group)
      }
      for (const [parentId, nodes] of groups) {
        const siblingIds = this.docIndex.childIds(parentId)
        const selectedIds = new Set(nodes.map(({ id }) => id))
        const movingIds = siblingIds.filter((id) => selectedIds.has(id))
        const movingIndexes = movingIds.map((id) => siblingIds.indexOf(id))
        const remainingLength = siblingIds.length - movingIds.length
        const firstIndex = Math.min(...movingIndexes)
        const lastIndex = Math.max(...movingIndexes)
        let slot = remainingLength
        if (type === 'top') slot = 0
        if (type === 'up') slot = Math.max(0, firstIndex - 1)
        if (type === 'down')
          slot = Math.min(remainingLength, lastIndex - movingIds.length + 2)
        this.docMutator.reorderNodes(parentId, movingIds, slot)
      }
    })

    this.undo.track('all', t('reorder nodes'))
  }

  wrapInFrame() {
    const branches = this.getTopSelectedBranches()
    if (branches.length === 0) return

    const selected = branches.map(({ node }) => node)
    const parent = this.getCommonParent(branches)
    const { frame, frameWorldMatrix, index } = this.prepareWrapFrame(
      selected,
      parent,
    )

    this.yDoc.transact(() => {
      this.docMutator.insertNodes(parent.id, [frame], index)
      this.reparentNodes(selected, frame, frameWorldMatrix, 0)
    })
    this.select.replaceSelection({ [frame.id]: true })
    this.undo.track('all', t('create frame'))
  }

  private prepareWrapFrame(selected: S.Node[], parent: S.Parent) {
    const selectionBounds = selected.map(
      (node) => this.renderTree.findElem(node.id).aabb,
    )
    const rect = AABB.rect(AABB.merge(selectionBounds))
    const frameWorldMatrix = Matrix.identity().shift(rect)
    const parentWorldMatrix = this.getParentWorldMatrix(parent)
    const frame = this.docCreator.frame({
      ...MRect.fromRect(
        rect,
        Matrix.getLocal(frameWorldMatrix, parentWorldMatrix),
      ).plain(),
    })
    const index = selected.every((node) => node.belong.parentId === parent.id)
      ? Math.min(
          ...selected.map((node) =>
            this.docIndex.childIds(parent.id).indexOf(node.id),
          ),
        )
      : this.docIndex.childCount(parent.id)
    return { frame, frameWorldMatrix, index }
  }

  private getTopSelectedBranches() {
    const branches = this.select.getSelectedNodes().map(this.getSelectedBranch)
    return branches
      .filter(({ ancestors }) =>
        ancestors.every((parent) => !this.select.selection[parent.id]),
      )
      .sort((branch, otherBranch) => {
        const order = branch.paintOrder
        const otherOrder = otherBranch.paintOrder
        const firstDifference = order.findIndex(
          (index, depth) => index !== otherOrder[depth],
        )
        if (firstDifference === -1) return order.length - otherOrder.length
        return order[firstDifference] - (otherOrder[firstDifference] ?? -1)
      })
  }

  private getSelectedBranch(node: S.Node): SelectedBranch {
    const ancestors: S.Parent[] = []
    const paintOrder: number[] = []
    let child: S.Graph = node

    while (child.type === 'node' && child.belong.parentId) {
      const parent = this.docFinder.findParent(child.belong.parentId)
      ancestors.push(parent)
      paintOrder.push(this.docIndex.childIds(parent.id).indexOf(child.id))
      child = parent
    }
    return { node, ancestors, paintOrder: paintOrder.reverse() }
  }

  private getCommonParent(branches: SelectedBranch[]) {
    const [firstAncestorChain, ...otherAncestorChains] = branches.map(
      ({ ancestors }) => ancestors,
    )
    return (
      firstAncestorChain.find((parent) =>
        otherAncestorChains.every((ancestors) =>
          ancestors.some(({ id }) => id === parent.id),
        ),
      ) ?? this.select.getSelectedPage()
    )
  }

  private getParentWorldMatrix(parent: S.Parent) {
    return parent.type === 'page'
      ? Matrix.identity()
      : this.docHelper.getWorldRenderMatrix(parent)
  }

  previewDropFrame(sceneXY: IXY) {
    const dropFrame = this.findDropFrame(this.renderTree.sceneRoot, sceneXY)
    this.stageEvent.hintId = dropFrame?.id
  }

  reparentSelectedNodes(sceneXY: IXY) {
    this.stageEvent.hintId = undefined
    const parent =
      this.findDropFrame(this.renderTree.sceneRoot, sceneXY) ??
      this.select.getSelectedPage()
    const nodes = this.getTopSelectedBranches()
      .map(({ node }) => node)
      .filter((node) => node.belong.parentId !== parent.id)
    if (!nodes.length) return false

    const parentWorldMatrix = this.getParentWorldMatrix(parent)
    this.yDoc.transact(() => {
      this.reparentNodes(
        nodes,
        parent,
        parentWorldMatrix,
        this.docIndex.childCount(parent.id),
      )
    })
    return true
  }

  private reparentNodes(
    nodes: S.Node[],
    parent: S.Parent,
    parentWorldMatrix: S.Node['matrix'],
    index: number,
  ) {
    nodes.forEach((node) => {
      const nodeWorldMatrix = this.docHelper.getRootMatrix(node)
      const localMatrix = Matrix.getLocal(nodeWorldMatrix, parentWorldMatrix)

      this.docMutator.setMatrix(node, localMatrix.plain())
    })
    this.docMutator.reparentNodes(parent.id, nodes, index)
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

  altCopy() {
    let newSelection = <Selection>{}
    this.yDoc.transact(() => {
      newSelection = this.docMutator.cloneNodes(this.select.selectIds)
    })
    this.select.replaceSelection(newSelection)
  }

  private getDatumXY() {
    const selectIds = this.select.selectIds
    let datumId = ''

    if (selectIds.length === 1) {
      datumId = this.docFinder.findNode(firstOne(selectIds)!).belong.parentId
    }
    if (selectIds.length > 1) {
      const parentIds = new Set<string>()
      selectIds.forEach((id) =>
        parentIds.add(this.docFinder.findNode(id).belong.parentId),
      )
      if (parentIds.size === 1) datumId = firstOne(parentIds)!
      if (parentIds.size > 1) datumId = ''
    }

    if (!datumId) return XY.$(0, 0)

    const graph = this.docFinder.findGraph(datumId)
    if (!DocGuards.isPage(graph)) {
      const aabb = this.renderTree.findElem(graph.id).aabb
      return XY.$(aabb.minX, aabb.minY)
    } else {
      return XY.$(0, 0)
    }
  }
}
