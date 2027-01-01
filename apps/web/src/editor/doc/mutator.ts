import { type IXY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import equal from 'fast-deep-equal'
import { makeObservable } from 'mobx'
import { DocCreator } from 'src/editor/doc/creator'
import {
  DocGuards,
  OrderKey,
  type OrderedEntry,
  GraphTraverser,
} from '@sigma/doc-core'
import { DocHelper } from 'src/editor/doc/helper'
import { DocIndex } from 'src/editor/doc/doc-index'
import type { IMatrix } from 'src/editor/geometry'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'

export type NodeFieldPatch<N extends S.Node = S.Node> = Partial<
  Omit<N, 'id' | 'type' | 'variant' | 'belong'>
>

type NodeFieldEntry<N extends S.Node = S.Node> = N extends S.Node
  ? {
      [K in keyof NodeFieldPatch<N>]-?: [K, NodeFieldPatch<N>[K]]
    }[keyof NodeFieldPatch<N>]
  : never

type NodeFieldPath = {
  [K in NodeFieldEntry[0]]: [typeof GRAPHS, ID, K]
}[NodeFieldEntry[0]]

type NodeGeometry = {
  width?: number
  height?: number
  matrix?: IMatrix
  points?: S.Point[]
}

export class DocMutator extends Service {
  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly docCreator = inject(DocCreator),
    private readonly docIndex = inject(DocIndex),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  batch(fn: () => void) {
    this.assertWritable()
    this.yDoc.transact(fn)
  }

  setDocName(name: string) {
    this.assertWritable()
    if (equal(this.yDoc.doc.meta.name, name)) return

    this.yDoc.transact(() => this.yDoc.set(['meta', 'name'], name))
  }

  renamePage(pageId: ID, name: string) {
    this.assertWritable()
    const page = this.requirePage(pageId)
    if (page.name === name) return

    this.yDoc.transact(() => this.yDoc.set<S.Page>([GRAPHS, pageId, 'name'], name))
  }

  setPageBackground(pageId: ID, background: string) {
    this.assertWritable()
    const page = this.requirePage(pageId)
    if (equal(page.background, background)) return

    this.yDoc.transact(() =>
      this.yDoc.set<S.Page>([GRAPHS, pageId, 'background'], background),
    )
  }

  addPage(page: S.Page) {
    this.assertWritable()
    this.assertId(page.id)

    const { graphs, meta } = this.yDoc.doc
    if (page.type !== 'page') throw new Error(`Invalid page: ${page.id}`)
    if (Object.hasOwn(graphs, page.id) || meta.pageIds.includes(page.id))
      throw new Error(`Duplicate page ID: ${page.id}`)

    this.yDoc.transact(() => {
      this.yDoc.set<S.Page>([GRAPHS, page.id], page)
      this.yDoc.insert<S.Meta>(['meta', 'pageIds'], page.id)
    })
  }

  removePage(pageId: ID) {
    this.assertWritable()
    const { pageIds } = this.yDoc.doc.meta
    const pageIndex = pageIds.indexOf(pageId)
    if (pageIds.length <= 1) throw new Error('Cannot remove the last page')
    if (pageIndex < 0) throw new Error(`Unlisted page: ${pageId}`)
    this.requirePage(pageId)

    const descendantIds = this.collectDescendantIds(pageId)

    this.yDoc.transact(() => {
      for (const id of descendantIds) this.yDoc.delete<S.Node>([GRAPHS, id])
      this.yDoc.delete<S.Page>([GRAPHS, pageId])
      this.yDoc.delete<S.Meta>(['meta', 'pageIds', pageIndex])
    })
  }

  setNodeFields<N extends S.Node>(nodeId: ID, fields: NodeFieldPatch<N>) {
    this.assertWritable()
    const node = this.requireNode(nodeId)
    for (const key of ['id', 'type', 'variant', 'belong']) {
      if (Object.hasOwn(fields, key)) throw new Error(`Forbidden node field: ${key}`)
    }

    this.writeNodeFields<N>(node, fields)
  }

  setNodeGeometry(node: S.Node, geometry: NodeGeometry) {
    this.assertWritable()
    const current = this.requireNode(node.id)
    const {
      width = current.width,
      height = current.height,
      matrix,
      points,
    } = geometry
    const fields: NodeGeometry = { width, height }

    if (points !== undefined) fields.points = points
    else if (
      (current.variant === 'path' || current.variant === 'line') &&
      (width !== current.width || height !== current.height)
    ) {
      fields.points = this.scalePoints(current, width, height)
    }
    if (matrix !== undefined) fields.matrix = matrix

    this.writeNodeFields<S.Vector>(current, fields)
  }

  setNodeSize(node: S.Node, width: number, height: number) {
    this.setNodeGeometry(node, { width, height })
  }

  setMatrix(node: S.Node, matrix: IMatrix) {
    this.assertWritable()
    const current = this.requireNode(node.id)
    if (equal(current.matrix, matrix)) return

    this.yDoc.transact(() =>
      this.yDoc.set<S.Node>([GRAPHS, node.id, 'matrix'], matrix),
    )
  }

  addNodes(nodes: S.Node[]) {
    this.assertWritable()
    const { graphs } = this.yDoc.doc
    const changes = nodes.filter((node) => !equal(graphs[node.id], node))
    if (!changes.length) return

    this.yDoc.transact(() => {
      for (const node of changes) this.yDoc.set<S.Node>([GRAPHS, node.id], node)
    })
  }

  insertNodes(parentId: ID, nodes: S.Node[], slot?: number) {
    this.assertWritable()
    if (!nodes.length) return
    this.assertParent(parentId)

    const siblings = this.docIndex.entries(parentId)
    const ids = nodes.map(({ id }) => id)
    const plan = OrderKey.planInsert(siblings, slot ?? siblings.length, ids)
    const incoming = new Map(nodes.map((node) => [node.id, node]))

    this.yDoc.transact(() => this.writeEntries(parentId, plan, incoming))
  }

  reparentNodes(
    parentId: ID,
    nodes: S.Node[],
    slot?: number,
    matrices?: ReadonlyMap<ID, IMatrix>,
  ) {
    this.assertWritable()
    if (!nodes.length) return

    const { currentNodes, movingIds, movingSet } = this.validateReparent(
      parentId,
      nodes,
    )
    const siblings = this.docIndex
      .entries(parentId)
      .filter(({ id }) => !movingSet.has(id))
    const plan = OrderKey.planInsert(siblings, slot ?? siblings.length, movingIds)

    this.yDoc.transact(() => {
      for (const node of currentNodes) {
        const matrix = matrices?.get(node.id)
        if (matrix && !equal(node.matrix, matrix))
          this.yDoc.set<S.Node>([GRAPHS, node.id, 'matrix'], matrix)
      }
      this.writeEntries(parentId, plan)
    })
  }

  reorderNodes(parentId: ID, movingIds: ID[], slot: number) {
    this.assertWritable()
    if (!movingIds.length) return
    this.assertParent(parentId)

    const siblings = this.docIndex.entries(parentId)
    const plan = OrderKey.planReorder(siblings, movingIds, slot)

    this.yDoc.transact(() => this.writeEntries(parentId, plan))
  }

  deleteNodeIds(ids: readonly ID[]) {
    this.assertWritable()
    if (!ids.length) return

    this.yDoc.transact(() => {
      for (const id of ids) this.yDoc.delete<S.Node>([GRAPHS, id])
    })
  }

  cloneNodes(ids: ID[]): ID[] {
    this.assertWritable()

    const { clones, topLevelIds } = this.collectClones(ids)
    this.assignCloneOrderKeys(clones)
    this.addNodes(clones)

    return topLevelIds
  }

  private writeNodeFields<N extends S.Node>(
    node: S.Node,
    fields: NodeFieldPatch<N>,
  ) {
    const entries = Object.entries(fields) as NodeFieldEntry[]
    const changes = entries.filter(
      ([key, value]) => !equal(Reflect.get(node, key), value),
    )
    if (!changes.length) return

    this.yDoc.transact(() => {
      for (const [key, value] of changes) {
        const path = [GRAPHS, node.id, key] as NodeFieldPath
        this.yDoc.set(path, value)
      }
    })
  }

  private scalePoints(node: S.Vector, width: number, height: number) {
    const scaleX = node.width === 0 ? 1 : width / node.width
    const scaleY = node.height === 0 ? 1 : height / node.height
    const scalePoint = ({ x, y }: IXY) => ({ x: x * scaleX, y: y * scaleY })

    return node.points.map((point) => ({
      ...point,
      ...scalePoint(point),
      ...(point.in && { in: scalePoint(point.in) }),
      ...(point.out && { out: scalePoint(point.out) }),
    }))
  }

  private collectDescendantIds(pageId: ID) {
    const descendantIds: ID[] = []
    new GraphTraverser({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      leave: ({ graph }) => descendantIds.push(graph.id),
    }).traverse(this.docIndex.childIds(pageId))

    return descendantIds
  }

  private validateReparent(parentId: ID, nodes: S.Node[]) {
    this.assertParent(parentId)
    const currentNodes = nodes.map(({ id }) => this.requireNode(id))
    const movingIds = currentNodes.map(({ id }) => id)
    const movingSet = new Set(movingIds)
    if (movingSet.size !== movingIds.length) throw new Error('Duplicate moving ID')

    this.assertAcyclic(parentId, movingSet)
    return { currentNodes, movingIds, movingSet }
  }

  private collectClones(ids: ID[]) {
    const clones: S.Node[] = []
    const topLevelIds: ID[] = []

    new GraphTraverser<{ newNode?: S.Node }>({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      enter: (context) => {
        const { graph, parent, forwardCtx, depth } = context
        if (!DocGuards.isNode(graph)) return false
        const cloneParent = forwardCtx?.newNode ?? parent
        if (!cloneParent) return false

        const cloned = DocHelper.clone(graph, {
          name: this.docCreator.cloneNodeName(graph),
        })
        cloned.belong = { parentId: cloneParent.id, index: graph.belong.index }
        clones.push(cloned)
        if (depth === 0) topLevelIds.push(cloned.id)
        context.newNode = cloned
      },
    }).traverse(ids)

    return { clones, topLevelIds }
  }

  private assignCloneOrderKeys(clones: S.Node[]) {
    const clonesByParent = new Map<ID, S.Node[]>()
    for (const cloned of clones) {
      const group = clonesByParent.get(cloned.belong.parentId) ?? []
      group.push(cloned)
      clonesByParent.set(cloned.belong.parentId, group)
    }

    for (const [parentId, parentClones] of clonesByParent) {
      const siblings = this.docIndex.entries(parentId)
      const cloneIds = parentClones.map(({ id }) => id)
      const plan = OrderKey.planInsert(siblings, siblings.length, cloneIds)
      plan.forEach(({ index }, position) => {
        parentClones[position].belong.index = index
      })
    }
  }

  private assertWritable() {
    if (this.yDoc.readOnly) throw new Error('Document is read-only')
  }

  private assertId(id: ID) {
    if (
      typeof id !== 'string' ||
      !id.trim() ||
      ['__proto__', 'prototype', 'constructor'].includes(id)
    )
      throw new Error(`Invalid graph ID: ${id}`)
  }

  private requirePage(id: ID) {
    const page = this.yDoc.doc.graphs[id]
    if (!DocGuards.isPage(page) || page.id !== id)
      throw new Error(`Invalid page: ${id}`)
    return page
  }

  private requireNode(id: ID) {
    const node = this.yDoc.doc.graphs[id]
    if (node?.type !== 'node' || node.id !== id)
      throw new Error(`Invalid node: ${id}`)
    return node
  }

  private assertParent(id: string) {
    const parent = this.yDoc.doc.graphs[id]
    if (!DocGuards.isParent(parent) || parent.id !== id)
      throw new Error(`Invalid parent: ${id}`)
  }

  private assertAcyclic(parentId: ID, movingSet: ReadonlySet<ID>) {
    const visited = new Set<ID>()
    let ancestor = this.yDoc.doc.graphs[parentId]
    while (ancestor?.type === 'node') {
      if (movingSet.has(ancestor.id) || visited.has(ancestor.id))
        throw new Error(`Parent cycle: ${ancestor.id}`)
      visited.add(ancestor.id)
      ancestor = this.yDoc.doc.graphs[ancestor.belong.parentId]
    }
  }

  private writeEntries(
    parentId: string,
    entries: readonly OrderedEntry[],
    incoming?: ReadonlyMap<string, S.Node>,
  ) {
    const { graphs } = this.yDoc.doc
    for (const { id, index } of entries) {
      const node = incoming?.get(id)
      const belong = { parentId, index }
      if (node) {
        const inserted = { ...node, belong }
        if (!equal(graphs[id], inserted))
          this.yDoc.set<S.Node>([GRAPHS, id], inserted)
      } else {
        const current = graphs[id]
        if (current?.type === 'node' && !equal(current.belong, belong))
          this.yDoc.set<S.Node>([GRAPHS, id, 'belong'], belong)
      }
    }
  }
}
