import { type IXY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { makeObservable } from 'mobx'
import { DocCreator } from 'src/editor/doc/creator'
import { DocGuards } from 'src/editor/doc/guards'
import { DocHelper } from 'src/editor/doc/helper'
import { DocIndex } from 'src/editor/doc/doc-index'
import { OrderKey, type OrderedEntry } from 'src/editor/doc/order-key'
import { createGraphTraverse } from 'src/editor/doc/traverse'
import { IMatrix } from 'src/editor/geometry'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'

export class DocMutator extends Service {
  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly docCreator = inject(DocCreator),
    private readonly docIndex = inject(DocIndex),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  setNodeSize(node: S.Node, width: number, height: number) {
    if (node.width === width && node.height === height) return
    if (node.variant === 'path' || node.variant === 'line') {
      const scaleX = node.width === 0 ? 1 : width / node.width
      const scaleY = node.height === 0 ? 1 : height / node.height
      const scalePoint = ({ x, y }: IXY) => ({ x: x * scaleX, y: y * scaleY })
      const points = node.points.map((point) => ({
        ...point,
        ...scalePoint(point),
        ...(point.in && { in: scalePoint(point.in) }),
        ...(point.out && { out: scalePoint(point.out) }),
      }))
      this.yDoc.set<S.Node>([GRAPHS, node.id, 'points'], points)
    }
    this.yDoc.set<S.Node>([GRAPHS, node.id, 'width'], width)
    this.yDoc.set<S.Node>([GRAPHS, node.id, 'height'], height)
  }

  setMatrix(node: S.Node, matrix: IMatrix) {
    this.yDoc.set<S.Node>([GRAPHS, node.id, 'matrix'], matrix)
  }

  addNodes(nodes: S.Node[]) {
    nodes.forEach((node) => this.yDoc.set<S.Node>([GRAPHS, node.id], node))
  }

  insertNodes(
    parentId: ID,
    nodes: S.Node[],
    slot = this.docIndex.childCount(parentId),
  ) {
    if (!nodes.length) return
    const incomingIds = nodes.map(({ id }) => id)
    const plan = OrderKey.planInsert(
      this.docIndex.entries(parentId),
      slot,
      incomingIds,
    )
    const planById = new Map(plan.map((entry) => [entry.id, entry]))
    for (const node of nodes) this.writeNode(node, planById.get(node.id)!, parentId)
    this.writeEntries(plan, incomingIds)
  }

  reparentNodes(parentId: ID, nodes: S.Node[], slot?: number) {
    if (!nodes.length) return
    const movingIds = new Set(nodes.map(({ id }) => id))
    const siblings = this.docIndex
      .entries(parentId)
      .filter(({ id }) => !movingIds.has(id))
    const plan = OrderKey.planInsert(siblings, slot ?? siblings.length, [
      ...movingIds,
    ])
    plan.forEach(({ id, index }) => {
      const graph = this.yDoc.doc.graphs[id]
      if (!graph || graph.type !== 'node') return
      const nextParentId = movingIds.has(id) ? parentId : graph.belong.parentId
      this.yDoc.set<S.Node>([GRAPHS, id, 'belong'], {
        parentId: nextParentId,
        index,
      })
    })
  }

  reorderNodes(parentId: ID, movingIds: ID[], slot: number) {
    if (!movingIds.length) return
    const siblings = this.docIndex.entries(parentId)
    const remaining = siblings.filter(({ id }) => !movingIds.includes(id))
    const safeSlot = Math.max(0, Math.min(slot, remaining.length))
    this.writeEntries(OrderKey.planReorder(siblings, movingIds, safeSlot), [])
  }

  removeNodes(nodes: S.Node[]) {
    this.deleteNodeIds(nodes.map(({ id }) => id))
  }

  deleteNodeIds(ids: readonly ID[]) {
    ids.forEach((id) => this.yDoc.delete<S.Node>([GRAPHS, id]))
  }

  cloneNodes(ids: ID[]) {
    const clones: S.Node[] = []
    const topLevelIds: ID[] = []
    const traverse = createGraphTraverse<{ newNode?: S.Node }>({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      enter: (context) => {
        const { graph, parent, forwardCtx, depth } = context
        if (!DocGuards.isNode(graph)) return false
        const clone = DocHelper.clone(graph, {
          name: this.docCreator.createNodeName(graph.type),
        })
        const cloneParent = forwardCtx?.newNode ?? parent
        if (!cloneParent) return false
        clone.belong = { parentId: cloneParent.id, index: graph.belong.index }
        clones.push(clone)
        if (depth === 0) topLevelIds.push(clone.id)
        context.newNode = clone
      },
    })
    traverse(ids)
    const byParent = new Map<string, S.Node[]>()
    for (const clone of clones) {
      const parentId = clone.belong.parentId
      const group = byParent.get(parentId) ?? []
      group.push(clone)
      byParent.set(parentId, group)
    }
    for (const [parentId, parentClones] of byParent)
      this.insertNodes(parentId, parentClones)
    return Object.fromEntries(topLevelIds.map((id) => [id, true]))
  }

  private writeNode(node: S.Node, entry: OrderedEntry, parentId: string) {
    this.yDoc.set<S.Node>([GRAPHS, node.id], {
      ...node,
      belong: { parentId, index: entry.index },
    })
  }

  private writeEntries(entries: readonly OrderedEntry[], ignoredIds: readonly ID[]) {
    const ignored = new Set(ignoredIds)
    entries.forEach(({ id, index }) => {
      if (ignored.has(id)) return
      const graph = this.yDoc.doc.graphs[id]
      if (graph?.type === 'node')
        this.yDoc.set<S.Node>([GRAPHS, id, 'belong'], { ...graph.belong, index })
    })
  }
}
