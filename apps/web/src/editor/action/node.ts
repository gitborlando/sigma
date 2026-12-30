import { AABB } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { makeObservable, observable } from 'mobx'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocFinder } from 'src/editor/doc/finder'
import { DocGuards } from 'src/editor/doc/guards'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { createGraphTraverse } from 'src/editor/doc/traverse'
import { Matrix, MRect } from 'src/editor/geometry'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DocIndex } from 'src/editor/doc/doc-index'

type SelectedBranch = { node: S.Node; ancestors: S.Parent[]; paintOrder: number[] }
type ReorderDirection = 'up' | 'down' | 'top' | 'bottom'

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
    private readonly stageTextEditor = inject(StageTextEditor),
    private readonly docIndex = inject(DocIndex),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  startTextEdit(nodeId: ID) {
    if (nodeId === this.stageTextEditor.editingNodeId) return

    this.commitTextEdit()
    this.stageTextEditor.start(nodeId)
  }

  commitTextEdit() {
    const draft = this.stageTextEditor.consumeDraft()
    if (!draft?.changed) return

    const { nodeId, content } = draft
    const node = this.yDoc.doc.graphs[nodeId]
    if (node?.type !== 'node' || node.variant !== 'text') return

    const lines = this.elemDrawer.textBreaker.breakText(
      content,
      node.width,
      node.style,
    )
    const height = Math.max(node.height, lines.length * node.style.lineHeight)
    this.undo.runStep(
      t('edit text'),
      () => this.docMutator.setNodeFields<S.Text>(nodeId, { content, height }),
      { type: 'state' },
    )
  }

  renameNode(id: string, name: string) {
    this.undo.runStep(
      t('rename node'),
      () => this.docMutator.setNodeFields(id, { name }),
      { type: 'state' },
    )
    this.renamingNodeId = ''
  }

  selectAllNodes() {
    const selectIds = this.docIndex
      .childIds(this.select.getSelectedPage().id)
      .map((id) => [id, true])
    const selection = Object.fromEntries(selectIds)
    this.undo.runStep(
      t('select all nodes'),
      () => this.select.replaceSelection(selection),
      { type: 'client' },
    )
  }

  deleteSelectedNodes() {
    const ids: ID[] = []
    createGraphTraverse({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      leave: ({ graph, parent }) => {
        if (!parent || !DocGuards.isNode(graph)) return
        ids.push(graph.id)
      },
    })(this.select.selectIds)
    if (!ids.length) return

    this.undo.runStep(t('delete nodes'), () => {
      this.docMutator.deleteNodeIds(ids)
      this.select.clearSelect()
    })
  }

  copiedIds = <ID[]>[]

  copySelectedNodes() {
    this.copiedIds = [...this.select.selectIds]
  }

  pasteNodes() {
    const graphs = this.yDoc.doc.graphs
    const ids = this.copiedIds.filter(
      (id) => Object.hasOwn(graphs, id) && DocGuards.isNode(graphs[id]),
    )
    if (!ids.length) return

    this.undo.runStep(`${t('paste nodes')}: ${ids.length}`, () => {
      const clonedIds = this.docMutator.cloneNodes(ids)
      this.select.replaceSelection(
        Object.fromEntries(clonedIds.map((id) => [id, true])),
      )
    })
  }

  reHierarchySelectedNode(type: ReorderDirection) {
    const groups = new Map<string, S.Node[]>()
    for (const node of this.select.getSelectedNodes()) {
      const parentId = node.belong.parentId
      const group = groups.get(parentId) ?? []
      group.push(node)
      groups.set(parentId, group)
    }
    if (!groups.size) return

    this.undo.runStep(t('reorder nodes'), () => {
      this.docMutator.batch(() => {
        for (const [parentId, nodes] of groups)
          this.reorderSiblings(parentId, nodes, type)
      })
    })
  }

  private reorderSiblings(parentId: ID, nodes: S.Node[], type: ReorderDirection) {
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

  wrapInFrame() {
    const branches = this.getTopSelectedBranches()
    if (branches.length === 0) return

    const selected = branches.map(({ node }) => node)
    const parent = this.getCommonParent(branches)
    const { frame, frameWorldMatrix, index } = this.prepareWrapFrame(
      selected,
      parent,
    )

    this.undo.runStep(t('create frame'), () => {
      this.docMutator.batch(() => {
        this.docMutator.insertNodes(parent.id, [frame], index)
        this.reparentNodes(selected, frame, frameWorldMatrix, 0)
      })
      this.select.replaceSelection({ [frame.id]: true })
    })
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

  reparentSelectedNodes(parent: S.Parent) {
    const nodes = this.getTopSelectedBranches()
      .map(({ node }) => node)
      .filter((node) => node.belong.parentId !== parent.id)
    if (!nodes.length) return false

    const parentWorldMatrix = this.getParentWorldMatrix(parent)
    this.reparentNodes(
      nodes,
      parent,
      parentWorldMatrix,
      this.docIndex.childCount(parent.id),
    )
    return true
  }

  private reparentNodes(
    nodes: S.Node[],
    parent: S.Parent,
    parentWorldMatrix: S.Node['matrix'],
    index: number,
  ) {
    const matrices = new Map<ID, S.Node['matrix']>()
    for (const node of nodes) {
      const nodeWorldMatrix = this.docHelper.getRootMatrix(node)
      const localMatrix = Matrix.getLocal(nodeWorldMatrix, parentWorldMatrix)
      matrices.set(node.id, localMatrix.plain())
    }
    this.docMutator.reparentNodes(parent.id, nodes, index, matrices)
  }

  altCopy() {
    const clonedIds = this.docMutator.cloneNodes(this.select.selectIds)
    this.select.replaceSelection(
      Object.fromEntries(clonedIds.map((id) => [id, true])),
    )
  }
}
