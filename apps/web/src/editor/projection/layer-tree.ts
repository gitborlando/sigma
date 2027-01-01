import autoBind from 'auto-bind'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DocIndex } from 'src/editor/doc/doc-index'
import { type StructureChange, DocGuards, GraphTraverser } from '@sigma/doc-core'
import { action, computed, makeObservable, observable, runInAction } from 'mobx'
import { Select } from 'src/editor/select'
import { Service, inject } from '@gitborlando/di-service'

export type LayerNodeTreeInfo = {
  id: string
  indent: number
  ancestorIds: string[]
  isLast: boolean
  guides: boolean[]
  hasChildren: boolean
}

export class LayerNodeTree extends Service {
  private expandedNodeMap = observable.map<string, boolean>()
  @observable searchQuery = ''

  @action setSearchQuery(query: string) {
    this.searchQuery = query
  }

  @computed get nodeInfoList() {
    return this.getNodeInfoList()
  }

  @computed get hasNodeExpanded() {
    return this.nodeInfoList.some(
      ({ id }) =>
        DocGuards.isParent(this.yDoc.doc.graphs[id]) && this.expandedNodeMap.get(id),
    )
  }

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly docIndex = inject(DocIndex),
    private readonly select = inject(Select),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  @action reset() {
    this.searchQuery = ''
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

  @action revealNode(id: string) {
    if (this.searchQuery.trim()) {
      if (this.nodeInfoList.some((row) => row.id === id)) return
      this.setSearchQuery('')
    }

    let parent = this.docIndex.parentOf(id)
    while (parent && parent !== this.select.selectPageId) {
      this.expandedNodeMap.set(parent, true)
      parent = this.docIndex.parentOf(parent)
    }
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

  @computed private get searchNames() {
    const names = new Map<string, string>()
    const graphs = this.yDoc.doc.graphs
    const visit = (parentId: string) => {
      for (const id of this.docIndex.observedChildIds(parentId)) {
        const node = graphs[id]
        if (!node || names.has(id)) continue
        const name = this.yDoc.observedGraphField(id, 'name')
        names.set(id, name?.toLowerCase() ?? '')
        if (DocGuards.isParent(node)) visit(id)
      }
    }
    visit(this.select.selectPageId)
    return names
  }

  private matchingIds(query: string) {
    const matches = new Set<string>()
    for (const [id, name] of this.searchNames) {
      if (!name.includes(query)) continue

      let current: string | undefined = id
      while (current && !matches.has(current)) {
        matches.add(current)
        current = this.docIndex.parentOf(current)
      }
    }
    return matches
  }

  private getNodeInfoList() {
    const nodeInfoList: LayerNodeTreeInfo[] = []
    const pageId = this.select.selectPageId
    if (!pageId) return nodeInfoList
    const query = this.searchQuery.trim().toLowerCase()
    const matches = query ? this.matchingIds(query) : undefined
    const graphs = this.yDoc.doc.graphs
    const children = (parentId: string) => {
      const ids = this.docIndex.observedChildIds(parentId)
      return matches ? ids.filter((id) => matches.has(id)) : ids
    }

    const visit = (
      ids: readonly string[],
      ancestorIds: string[],
      guides: boolean[],
    ) => {
      for (const [index, id] of ids.entries()) {
        const graph = graphs[id]
        if (!graph || ancestorIds.includes(id)) continue
        const isLast = index === ids.length - 1
        const parent = DocGuards.isParent(graph)
        const expanded = parent && (matches || this.expandedNodeMap.get(id))
        const childIds = expanded ? children(id) : undefined
        // Folded branches only invalidate the list when the disclosure arrow changes.
        const hasChildren = childIds
          ? !!childIds.length
          : parent && computed(() => this.docIndex.observedChildCount(id) > 0).get()
        nodeInfoList.push({
          id,
          indent: guides.length,
          ancestorIds,
          guides,
          isLast,
          hasChildren,
        })
        if (childIds?.length)
          visit(childIds, [...ancestorIds, id], [...guides, !isLast])
      }
    }
    visit(children(pageId), [], [])
    return nodeInfoList
  }
}
