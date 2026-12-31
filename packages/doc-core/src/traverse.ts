import type * as S from '#doc-core/model'
import { DocGuards } from '#doc-core/guards'
import { GraphIndex } from '#doc-core/graph-index'

export type GraphTraverseOptions<ExtendCtx extends object = {}> = {
  getDoc: () => S.Doc
  enter?: (ctx: GraphTraverseContext<ExtendCtx>) => boolean | void
  leave?: (ctx: GraphTraverseContext<ExtendCtx>) => void
  getChildIds?: (parentId: string) => readonly string[]
}

export type GraphTraverseContext<ExtendCtx extends object = {}> = {
  doc: S.Doc
  graph: S.Graph
  depth: number
  index: number
  ancestors: S.Parent[]
  stopped: boolean
  stopPropagation: () => void
  childIds?: readonly string[]
  parent?: S.Parent
  forwardCtx?: GraphTraverseContext<ExtendCtx>
} & ExtendCtx

export class GraphTraverser<ExtendCtx extends object = {}> {
  private readonly options: GraphTraverseOptions<ExtendCtx>

  constructor(options: GraphTraverseOptions<ExtendCtx>) {
    this.options = options
  }

  traverse(ids: readonly string[]) {
    const { getDoc, getChildIds } = this.options
    if (getChildIds) return this.walk(ids, new Set(), getChildIds)

    const index = GraphIndex.fromGraphs(getDoc().graphs)
    this.walk(ids, new Set(), index.childIds.bind(index))
  }

  private walk(
    childIds: readonly string[],
    visited: Set<string>,
    getChildIds: (parentId: string) => readonly string[],
    parent?: S.Parent,
    forwardCtx?: GraphTraverseContext<ExtendCtx>,
    depth = 0,
  ) {
    const { enter, leave } = this.options
    let stopped = false
    const stopPropagation = () => (stopped = true)

    childIds.forEach((id, index) => {
      if (stopped || visited.has(id)) return
      visited.add(id)

      const doc = this.options.getDoc()
      const graph = doc.graphs[id]
      if (!graph) return

      const graphChildren = DocGuards.isParent(graph)
        ? getChildIds(graph.id)
        : undefined

      const ctx: GraphTraverseContext<ExtendCtx> = {
        ...({} as ExtendCtx),
        doc,
        graph,
        index,
        depth,
        forwardCtx,
        stopped,
        stopPropagation,
        childIds: graphChildren,
        ...this.lineage(doc, graph, parent, forwardCtx),
      }

      if (enter?.(ctx) !== false && graphChildren && DocGuards.isParent(graph)) {
        this.walk(graphChildren, visited, getChildIds, graph, ctx, depth + 1)
      }

      leave?.(ctx)
    })
  }

  private lineage(
    doc: S.Doc,
    graph: S.Graph,
    parent?: S.Parent,
    forwardCtx?: GraphTraverseContext<ExtendCtx>,
  ) {
    const ancestors = forwardCtx ? [...forwardCtx.ancestors] : []
    if (parent) ancestors.push(parent)

    if (!parent && graph.type === 'node' && graph.belong?.parentId) {
      const candidate = doc.graphs[graph.belong.parentId]
      if (DocGuards.isParent(candidate)) parent = candidate
    }

    return { parent, ancestors }
  }
}
