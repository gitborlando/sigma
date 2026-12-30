import autoBind from 'auto-bind'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DocIndex } from 'src/editor/doc/doc-index'
import type { StructureChange } from 'src/editor/doc/graph-index'
import { computed, makeObservable, observable, runInAction } from 'mobx'
import { DocGuards } from 'src/editor/doc/guards'
import { GraphTraverser } from 'src/editor/doc/traverse'
import { Select } from 'src/editor/select'
import { Service, inject } from '@gitborlando/di-service'

export type LayerNodeTreeInfo = { id: string; indent: number; ancestorIds: string[] }

export class LayerNodeTree extends Service {
  private expandedNodeMap = observable.map<string, boolean>()

  @computed get nodeInfoList() {
    return this.getNodeInfoList()
  }

  @computed get hasNodeExpanded() {
    return this.nodeInfoList.some(({ id }) => this.expandedNodeMap.get(id) === true)
  }

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly docIndex = inject(DocIndex),
    private readonly select = inject(Select),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  reset() {
    this.expandedNodeMap.clear()
  }

  applyStructure(change: StructureChange) {
    if (change.reset) return this.reset()

    change.removedIds.forEach((id) => this.expandedNodeMap.delete(id))
    for (const id of [...change.addedIds, ...change.movedIds]) {
      const parentId = this.docIndex.parentOf(id)
      if (!parentId) continue
      const parent = this.yDoc.doc.graphs[parentId]
      if (parent?.type === 'node' && parent.variant === 'frame')
        this.expandedNodeMap.set(parentId, true)
    }
  }

  getNodeExpanded(id: string) {
    return this.expandedNodeMap.get(id)
  }

  toggleNodeExpanded(id: string, expanded: boolean) {
    this.expandedNodeMap.set(id, expanded)
  }

  toggleAllNodeExpanded(expanded: boolean) {
    const traverser = new GraphTraverser({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      enter: ({ graph }) => {
        if (!DocGuards.isParent(graph)) return
        this.expandedNodeMap.set(graph.id, expanded)
      },
    })
    runInAction(() =>
      traverser.traverse(this.docIndex.childIds(this.select.selectPageId)),
    )
  }

  private getNodeInfoList() {
    const nodeInfoList: LayerNodeTreeInfo[] = []
    const pageId = this.select.selectPageId
    if (!pageId) return nodeInfoList
    const visit = (parentId: string, ancestorIds: string[]) => {
      for (const id of this.docIndex.observedChildIds(parentId)) {
        const graph = this.yDoc.doc.graphs[id]
        if (!graph || ancestorIds.includes(id)) continue
        nodeInfoList.push({ id, indent: ancestorIds.length, ancestorIds })
        if (DocGuards.isParent(graph) && this.expandedNodeMap.get(id))
          visit(id, [...ancestorIds, id])
      }
    }
    visit(pageId, [])
    return nodeInfoList
  }
}
