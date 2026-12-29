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
    this.assertWritable()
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
    this.assertWritable()
    this.yDoc.set<S.Node>([GRAPHS, node.id, 'matrix'], matrix)
  }

  addNodes(nodes: S.Node[]) {
    this.assertWritable()
    if (!nodes.length) return

    this.yDoc.transact(() => {
      for (const node of nodes) this.yDoc.set<S.Node>([GRAPHS, node.id], node)
    })
  }

  insertNodes(parentId: ID, nodes: S.Node[], slot?: number) {
    this.assertWritable()
    if (!nodes.length) return
    this.assertParent(parentId)

    const siblings = this.docIndex.entries(parentId)
    const ids = nodes.map(({ id }) => id)
    const plan = OrderKey.planInsert(siblings, slot ?? siblings.length, ids)

    this.commitEntries(parentId, plan, new Map(nodes.map((node) => [node.id, node])))
  }

  reparentNodes(parentId: ID, nodes: S.Node[], slot?: number) {
    this.assertWritable()
    if (!nodes.length) return
    this.assertParent(parentId)

    const ids = nodes.map(({ id }) => id)
    const moving = new Set(ids)
    let parent = this.yDoc.doc.graphs[parentId]
    while (parent?.type === 'node') {
      if (moving.has(parent.id)) throw new Error(`Parent cycle: ${parent.id}`)
      parent = this.yDoc.doc.graphs[parent.belong.parentId]
    }

    const siblings = this.docIndex
      .entries(parentId)
      .filter(({ id }) => !moving.has(id))
    const plan = OrderKey.planInsert(siblings, slot ?? siblings.length, ids)

    this.commitEntries(parentId, plan)
  }

  reorderNodes(parentId: ID, movingIds: ID[], slot: number) {
    this.assertWritable()
    if (!movingIds.length) return
    this.assertParent(parentId)

    const siblings = this.docIndex.entries(parentId)
    const plan = OrderKey.planReorder(siblings, movingIds, slot)

    this.commitEntries(parentId, plan)
  }

  removeNodes(nodes: S.Node[]) {
    this.deleteNodeIds(nodes.map(({ id }) => id))
  }

  deleteNodeIds(ids: readonly ID[]) {
    this.assertWritable()
    if (!ids.length) return

    this.yDoc.transact(() => {
      for (const id of ids) this.yDoc.delete<S.Node>([GRAPHS, id])
    })
  }

  cloneNodes(ids: ID[]) {
    this.assertWritable()

    const clones: S.Node[] = []
    const topLevelIds: ID[] = []
    const traverse = createGraphTraverse<{ newNode?: S.Node }>({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      enter: (context) => {
        const { graph, parent, forwardCtx, depth } = context
        if (!DocGuards.isNode(graph)) return false
        const cloneParent = forwardCtx?.newNode ?? parent
        if (!cloneParent) return false

        const clone = DocHelper.clone(graph, {
          name: this.docCreator.createNodeName(graph.type),
        })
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

    for (const [parentId, parentClones] of byParent) {
      const siblings = this.docIndex.entries(parentId)
      const ids = parentClones.map(({ id }) => id)
      const plan = OrderKey.planInsert(siblings, siblings.length, ids)
      plan.forEach(
        ({ index }, position) => (parentClones[position].belong.index = index),
      )
    }

    this.addNodes(clones)
    return Object.fromEntries(topLevelIds.map((id) => [id, true]))
  }

  private assertWritable() {
    if (this.yDoc.readOnly) throw new Error('Document is read-only')
  }

  private assertParent(id: string) {
    if (!DocGuards.isParent(this.yDoc.doc.graphs[id]))
      throw new Error(`Invalid parent: ${id}`)
  }

  private commitEntries(
    parentId: string,
    entries: readonly OrderedEntry[],
    incoming?: ReadonlyMap<string, S.Node>,
  ) {
    this.yDoc.transact(() => {
      for (const { id, index } of entries) {
        const node = incoming?.get(id)
        const belong = { parentId, index }
        if (node) this.yDoc.set<S.Node>([GRAPHS, id], { ...node, belong })
        else this.yDoc.set<S.Node>([GRAPHS, id, 'belong'], belong)
      }
    })
  }
}
