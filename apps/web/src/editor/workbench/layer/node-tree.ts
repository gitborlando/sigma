import autoBind from 'auto-bind'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DocIndex } from 'src/editor/doc/doc-index'
import { computed, makeObservable, observable } from 'mobx'
import { DocGuards } from 'src/editor/doc/guards'
import { createGraphTraverse } from 'src/editor/doc/traverse'
import { Select } from 'src/editor/select'
import { Service, inject } from '@gitborlando/di-service'

export type LayerNodeTreeInfo = { id: string; indent: number; ancestorIds: string[] }

export class LayerNodeTree extends Service {
  private expandedNodeMap = observable.map<string, boolean>()

  @computed get nodeInfoList() {
    this.select.selectPageId
    return this.getNodeInfoList()
  }

  @computed get hasNodeExpanded() {
    for (const expanded of this.expandedNodeMap.values()) {
      if (expanded) return true
    }
    return false
  }

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly docIndex = inject(DocIndex),
    private readonly select = inject(Select),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(
      this.docIndex.structureChange$.hook((change) => {
        if (change.reset) {
          this.expandedNodeMap.clear()
          return
        }
        change.removedIds.forEach((id) => this.expandedNodeMap.delete(id))
        for (const id of [...change.addedIds, ...change.movedIds]) {
          const parentId = this.docIndex.parentOf(id)
          const parent = parentId ? this.yDoc.doc.graphs[parentId] : undefined
          if (parent?.type === 'node' && parent.variant === 'frame')
            this.expandedNodeMap.set(parentId!, true)
        }
      }),
    )
  }

  getNodeExpanded(id: string) {
    return this.expandedNodeMap.get(id)
  }

  toggleNodeExpanded(id: string, expanded: boolean) {
    this.expandedNodeMap.set(id, expanded)
  }

  toggleAllNodeExpanded(expanded: boolean) {
    const traverse = createGraphTraverse({
      getDoc: () => this.yDoc.doc,
      getChildIds: this.docIndex.childIds,
      enter: ({ graph }) => {
        if (!DocGuards.isParent(graph)) return
        this.expandedNodeMap.set(graph.id, expanded)
      },
    })
    traverse(this.docIndex.childIds(this.select.getSelectedPage().id))
  }

  private getNodeInfoList() {
    const nodeInfoList: LayerNodeTreeInfo[] = []
    const page = this.select.getSelectedPage()
    const visit = (parentId: string, ancestorIds: string[]) => {
      for (const id of this.docIndex.observedChildIds(parentId)) {
        const graph = this.yDoc.doc.graphs[id]
        if (!graph || ancestorIds.includes(id)) continue
        nodeInfoList.push({ id, indent: ancestorIds.length, ancestorIds })
        if (DocGuards.isParent(graph) && this.expandedNodeMap.get(id))
          visit(id, [...ancestorIds, id])
      }
    }
    visit(page.id, [])
    return nodeInfoList
  }
}
