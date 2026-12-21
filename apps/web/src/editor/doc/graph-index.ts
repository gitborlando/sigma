import type { YPlainPatch } from '@gitborlando/y-plain'
import { OrderKey, type OrderedEntry } from 'src/editor/doc/order-key'
import { GRAPHS } from 'src/shared/constant'

export type NodeBelong = { readonly parentId: string; readonly index: string }
export type IndexedGraph = { id: string; type: string; belong?: unknown }
export type StructureChange = {
  reset: boolean
  addedIds: ReadonlySet<string>
  removedIds: ReadonlySet<string>
  movedIds: ReadonlySet<string>
  reorderedNodeIds: ReadonlySet<string>
  affectedParentIds: ReadonlySet<string>
  previousParents: ReadonlyMap<string, string>
}

type MutableStructureChange = {
  reset: boolean
  addedIds: Set<string>
  removedIds: Set<string>
  movedIds: Set<string>
  reorderedNodeIds: Set<string>
  affectedParentIds: Set<string>
  previousParents: Map<string, string>
}

type ParentBuckets = Map<string, Map<string, OrderedEntry>>

const EMPTY_CHILDREN: readonly never[] = Object.freeze([])

export class GraphIndex {
  private readonly childrenByParent = new Map<string, readonly OrderedEntry[]>()
  private readonly childIdsByParent = new Map<string, readonly string[]>()
  private readonly belongByNode = new Map<string, NodeBelong>()

  static fromGraphs(graphs: Record<string, IndexedGraph>) {
    const index = new GraphIndex()
    index.rebuild(graphs)
    return index
  }

  entries(parentId: string) {
    return this.childrenByParent.get(parentId) ?? EMPTY_CHILDREN
  }

  childIds(parentId: string) {
    return this.childIdsByParent.get(parentId) ?? EMPTY_CHILDREN
  }

  childCount(parentId: string) {
    return this.childIds(parentId).length
  }

  parentOf(nodeId: string) {
    return this.belongOf(nodeId)?.parentId
  }

  belongOf(nodeId: string) {
    return this.belongByNode.get(nodeId)
  }

  rebuild(graphs: Record<string, IndexedGraph>): StructureChange {
    const change = this.createChange(true)
    for (const [nodeId, { parentId }] of this.belongByNode) {
      change.previousParents.set(nodeId, parentId)
      change.affectedParentIds.add(parentId)
    }

    this.belongByNode.clear()
    this.childrenByParent.clear()
    this.childIdsByParent.clear()

    const buckets: ParentBuckets = new Map()
    for (const [nodeId, graph] of Object.entries(graphs)) {
      const belong = this.readBelong(graph)
      if (!belong) continue

      this.addToBucket(buckets, nodeId, belong)
      change.affectedParentIds.add(belong.parentId)
    }
    this.publishBuckets(buckets)
    return change
  }

  applyPatches(
    graphs: Record<string, IndexedGraph>,
    patches: readonly YPlainPatch[],
  ): StructureChange {
    const candidates = new Set<string>()
    for (const { keys } of patches) {
      const [root, nodeId, field] = keys
      if (root !== GRAPHS) continue
      if (keys.length === 1) return this.rebuild(graphs)
      if (
        typeof nodeId === 'string' &&
        (keys.length === 2 || field === 'belong' || field === 'type')
      ) {
        candidates.add(nodeId)
      }
    }

    const change = this.createChange(false)
    const buckets: ParentBuckets = new Map()
    for (const nodeId of candidates) {
      this.reconcile(nodeId, this.readBelong(graphs[nodeId]), change, buckets)
    }
    this.publishBuckets(buckets)
    return change
  }

  private createChange(reset: boolean): MutableStructureChange {
    return {
      reset,
      addedIds: new Set(),
      removedIds: new Set(),
      movedIds: new Set(),
      reorderedNodeIds: new Set(),
      affectedParentIds: new Set(),
      previousParents: new Map(),
    }
  }

  private readBelong(graph?: IndexedGraph): NodeBelong | undefined {
    if (graph?.type !== 'node') return
    const { belong } = graph
    if (!belong || typeof belong !== 'object') return
    if (!('parentId' in belong) || !('index' in belong)) return

    const { parentId, index } = belong
    if (
      typeof parentId !== 'string' ||
      !parentId ||
      typeof index !== 'string' ||
      !index
    ) {
      return
    }
    return Object.freeze({ parentId, index })
  }

  private reconcile(
    nodeId: string,
    next: NodeBelong | undefined,
    change: MutableStructureChange,
    buckets: ParentBuckets,
  ) {
    const previous = this.belongByNode.get(nodeId)
    if (previous?.parentId === next?.parentId && previous?.index === next?.index)
      return

    this.recordChange(change, nodeId, previous, next)
    if (previous) {
      this.belongByNode.delete(nodeId)
      this.editBucket(buckets, previous.parentId).delete(nodeId)
      change.affectedParentIds.add(previous.parentId)
    }
    if (next) {
      this.addToBucket(buckets, nodeId, next)
      change.affectedParentIds.add(next.parentId)
    }
  }

  private recordChange(
    change: MutableStructureChange,
    nodeId: string,
    previous: NodeBelong | undefined,
    next: NodeBelong | undefined,
  ) {
    if (!previous) {
      change.addedIds.add(nodeId)
      return
    }
    if (previous.parentId === next?.parentId) {
      change.reorderedNodeIds.add(nodeId)
      return
    }

    change.previousParents.set(nodeId, previous.parentId)
    if (next) change.movedIds.add(nodeId)
    else change.removedIds.add(nodeId)
  }

  private editBucket(buckets: ParentBuckets, parentId: string) {
    const dirtyBucket = buckets.get(parentId)
    if (dirtyBucket) return dirtyBucket

    const bucket = new Map(this.entries(parentId).map((entry) => [entry.id, entry]))
    buckets.set(parentId, bucket)
    return bucket
  }

  private addToBucket(buckets: ParentBuckets, nodeId: string, belong: NodeBelong) {
    this.belongByNode.set(nodeId, belong)
    this.editBucket(buckets, belong.parentId).set(
      nodeId,
      Object.freeze({ id: nodeId, index: belong.index }),
    )
  }

  private publishBuckets(buckets: ParentBuckets) {
    for (const [parentId, bucket] of buckets) {
      if (!bucket.size) {
        this.childrenByParent.delete(parentId)
        this.childIdsByParent.delete(parentId)
        continue
      }

      const entries = [...bucket.values()].sort(OrderKey.compareEntries)
      this.childrenByParent.set(parentId, Object.freeze(entries))
      this.childIdsByParent.set(parentId, Object.freeze(entries.map(({ id }) => id)))
    }
  }
}
