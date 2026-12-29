import { Service } from '@gitborlando/di-service'
import autoBind from 'auto-bind'
import type { YPlainPatch } from '@gitborlando/y-plain'
import { createAtom, runInAction, type IAtom } from 'mobx'
import {
  GraphIndex,
  type IndexedGraph,
  type StructureChange,
} from 'src/editor/doc/graph-index'

export class DocIndex extends Service {
  private readonly graphIndex = new GraphIndex()
  private readonly parentAtomMap = new Map<string, IAtom>()

  constructor() {
    super()
    autoBind(this)
    this.effect(() => this.parentAtomMap.clear())
  }

  observedChildIds(parentId: string) {
    this.observeParent(parentId)
    return this.childIds(parentId)
  }

  observedChildCount(parentId: string) {
    this.observeParent(parentId)
    return this.childCount(parentId)
  }

  childIds(parentId: string) {
    return this.graphIndex.childIds(parentId)
  }

  entries(parentId: string) {
    return this.graphIndex.entries(parentId)
  }

  childCount(parentId: string) {
    return this.graphIndex.childCount(parentId)
  }

  parentOf(nodeId: string) {
    return this.graphIndex.parentOf(nodeId)
  }

  belongOf(nodeId: string) {
    return this.graphIndex.belongOf(nodeId)
  }

  isInPage(nodeId: string, pageId: string) {
    const visited = new Set<string>()
    let parentId = this.parentOf(nodeId)
    while (parentId && !visited.has(parentId)) {
      if (parentId === pageId) return true
      visited.add(parentId)
      parentId = this.parentOf(parentId)
    }
    return false
  }

  rebuild(graphs: Record<string, IndexedGraph>) {
    const change = this.graphIndex.rebuild(graphs)
    this.notify(change)
    return change
  }

  applyPatches(
    graphs: Record<string, IndexedGraph>,
    patches: readonly YPlainPatch[],
  ) {
    const change = this.graphIndex.applyPatches(graphs, patches)
    this.notify(change)
    return change
  }

  private observeParent(parentId: string) {
    const existing = this.parentAtomMap.get(parentId)
    if (existing) {
      existing.reportObserved()
      return
    }

    const atom = createAtom(`DocIndex.children.${parentId}`, undefined, () => {
      if (this.parentAtomMap.get(parentId) === atom)
        this.parentAtomMap.delete(parentId)
    })
    if (atom.reportObserved()) this.parentAtomMap.set(parentId, atom)
  }

  private notify(change: StructureChange) {
    if (!change.reset && !change.affectedParentIds.size) return

    runInAction(() => {
      if (change.reset) {
        for (const atom of this.parentAtomMap.values()) atom.reportChanged()
        return
      }

      for (const parentId of change.affectedParentIds) {
        this.parentAtomMap.get(parentId)?.reportChanged()
      }
    })
  }
}
