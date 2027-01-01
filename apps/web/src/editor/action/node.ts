import { AABB, type IXY } from '@gitborlando/geo'
import { clone, getSet } from '@gitborlando/utils'
import autoBind from 'auto-bind'
import { makeObservable, observable } from 'mobx'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocFinder } from 'src/editor/doc/finder'
import { DocGuards, OrderKey, GraphTraverser } from '@sigma/doc-core'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { Matrix, MRect } from 'src/editor/geometry'
import type { ImportedGraphic } from 'src/editor/io/types'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DocIndex } from 'src/editor/doc/doc-index'

type SelectedBranch = { node: S.Node; ancestors: S.Parent[]; paintOrder: number[] }
type ReorderDirection = 'up' | 'down' | 'top' | 'bottom'
type ClipboardSnapshot = {
  roots: { id: ID; sourceParentId: ID; worldMatrix: S.Node['matrix'] }[]
  nodes: Record<ID, S.Node>
  children: Record<ID, ID[]>
}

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
    this.undo.runStep(t('edit text'), () =>
      this.docMutator.setNodeFields<S.Text>(nodeId, { content, height }),
    )
  }

  renameNode(id: string, name: string) {
    this.undo.runStep(t('rename node'), () =>
      this.docMutator.setNodeFields(id, { name }),
    )
    this.renamingNodeId = ''
  }

  toggleNodeVisible(id: ID) {
    if (this.yDoc.readOnly) return
    const node = this.yDoc.doc.graphs[id]
    if (!DocGuards.isNode(node)) return

    this.undo.runStep(t('toggle visibility'), () =>
      this.docMutator.setNodeFields(id, { visible: !node.visible }),
    )
  }

  selectAllNodes() {
    const selectIds = this.docIndex
      .childIds(this.select.getSelectedPage().id)
      .map((id) => [id, true])
    const selection = Object.fromEntries(selectIds)
    this.commitTextEdit()
    this.select.replaceSelection(selection)
  }

  deleteSelectedNodes() {
    const ids: ID[] = []
    new GraphTraverser({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      leave: ({ graph, parent }) => {
        if (!parent || !DocGuards.isNode(graph)) return
        ids.push(graph.id)
      },
    }).traverse(this.select.selectIds)
    if (!ids.length) return

    this.undo.runStep(t('delete nodes'), () => {
      this.docMutator.deleteNodeIds(ids)
      this.select.clearSelect()
    })
  }

  insertGraphics(graphics: ImportedGraphic[], center: IXY, frameId = '') {
    if (!graphics.length) return

    const frame = this.yDoc.doc.graphs[frameId]
    const dropFrame =
      frame?.type === 'node' &&
      frame.variant === 'frame' &&
      this.docIndex.isInPage(frameId, this.select.selectPageId)
        ? frame
        : undefined
    const parent = dropFrame ?? this.select.getSelectedPage()
    const inverse =
      dropFrame && this.docHelper.getWorldRenderMatrix(dropFrame).invert()
    const roots = graphics.map(({ root }, index) => {
      const offset = index * 24
      const matrix = Matrix.identity().translate(
        center.x + offset - root.width / 2,
        center.y + offset - root.height / 2,
      )
      if (inverse) matrix.prepend(inverse)
      root.matrix = matrix.plain()
      return root
    })

    const children = graphics.flatMap((graphic) => graphic.children)
    const description = graphics.some((graphic) => graphic.svg)
      ? t('insert svg')
      : t('insert image')
    this.undo.runStep(description, () => {
      this.docMutator.batch(() => {
        this.docMutator.insertNodes(parent.id, roots)
        this.docMutator.addNodes(children)
      })
      this.select.replaceSelection(
        Object.fromEntries(roots.map(({ id }) => [id, true])),
      )
    })
  }

  private clipboard?: ClipboardSnapshot

  get hasClipboard(): boolean {
    return !!this.clipboard
  }

  copySelectedNodes() {
    const branches = this.getTopSelectedBranches()
    if (!branches.length) return

    const roots = branches.map(({ node }) =>
      Object.freeze({
        id: node.id,
        sourceParentId: node.belong.parentId,
        worldMatrix: Object.freeze(this.docHelper.getRootMatrix(node).plain()),
      }),
    )
    const nodes: Record<ID, S.Node> = {}
    const children: Record<ID, ID[]> = {}
    new GraphTraverser({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      enter: ({ doc, graph, childIds }) => {
        if (graph.type !== 'node') return false
        nodes[graph.id] = clone(graph)
        const nodeIds = childIds?.filter((id) => doc.graphs[id]?.type === 'node')
        if (nodeIds?.length) children[graph.id] = nodeIds
      },
    }).traverse(roots.map(({ id }) => id))
    this.clipboard = { roots, nodes, children }
  }

  pasteNodes() {
    const snapshot = this.clipboard
    if (!snapshot) return

    const count = snapshot.roots.length
    this.undo.runStep(`${t('paste nodes')}: ${count}`, () => {
      let pastedRootIds: ID[] = []
      this.docMutator.batch(() => {
        pastedRootIds = this.insertClipboard(snapshot)
      })
      this.select.replaceSelection(
        Object.fromEntries(pastedRootIds.map((id) => [id, true])),
      )
    })
  }

  private insertClipboard(snapshot: ClipboardSnapshot) {
    const pageId = this.select.getSelectedPage().id
    const { clones, descendants } = this.instantiateClipboard(snapshot)
    const groups = new Map<ID, S.Node[]>()
    const pastedRootIds = snapshot.roots.map(
      ({ id, sourceParentId, worldMatrix }) => {
        const root = clones[id]
        const parent = this.yDoc.doc.graphs[sourceParentId]
        const keepParent =
          DocGuards.isParent(parent) &&
          parent.id === sourceParentId &&
          (sourceParentId === pageId ||
            this.docIndex.isInPage(sourceParentId, pageId))
        const parentId = keepParent ? sourceParentId : pageId
        if (!keepParent) root.matrix = { ...worldMatrix }
        getSet(groups, parentId, (): S.Node[] => []).push(root)
        return root.id
      },
    )

    for (const [parentId, roots] of groups)
      this.docMutator.insertNodes(parentId, roots)
    this.docMutator.addNodes(descendants)
    return pastedRootIds
  }

  private instantiateClipboard(snapshot: ClipboardSnapshot) {
    const clones: Record<ID, S.Node> = {}
    for (const node of Object.values(snapshot.nodes)) {
      clones[node.id] = DocHelper.clone(node, {
        name: this.docCreator.cloneNodeName(node),
      })
    }

    const descendants: S.Node[] = []
    for (const [sourceId, children] of Object.entries(snapshot.children)) {
      const parentId = clones[sourceId].id
      const childIds = children.map((id) => clones[id].id)
      const plan = OrderKey.planInsert([], 0, childIds)
      children.forEach((id, position) => {
        const child = clones[id]
        child.belong = { parentId, index: plan[position].index }
        descendants.push(child)
      })
    }
    return { clones, descendants }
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
    const ids = this.getTopSelectedBranches().map(({ node }) => node.id)
    const clonedIds = this.docMutator.cloneNodes(ids)
    this.select.replaceSelection(
      Object.fromEntries(clonedIds.map((id) => [id, true])),
    )
  }
}
