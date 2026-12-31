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
    const index = getChildIds ? undefined : GraphIndex.fromGraphs(getDoc().graphs)
    const children = getChildIds ?? index!.childIds.bind(index)
    this.walk(undefined, ids, 0, new Set(), children)
  }

  private walk(
    parent: S.Parent | undefined,
    childIds: readonly string[],
    depth: number,
    visited: Set<string>,
    getChildIds: (parentId: string) => readonly string[],
    forwardCtx?: GraphTraverseContext<ExtendCtx>,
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

      let ctxParent = parent
      if (!ctxParent && graph.type === 'node' && graph.belong?.parentId) {
        const candidate = doc.graphs[graph.belong.parentId]
        if (DocGuards.isParent(candidate)) ctxParent = candidate
      }

      const ancestors = forwardCtx ? [...forwardCtx.ancestors] : []
      if (parent) ancestors.push(parent)

      const ctx: GraphTraverseContext<ExtendCtx> = {
        ...({} as ExtendCtx),
        doc,
        graph,
        index,
        depth,
        childIds: graphChildren,
        forwardCtx,
        parent: ctxParent,
        ancestors,
        stopped,
        stopPropagation,
      }

      if (enter?.(ctx) !== false && graphChildren && DocGuards.isParent(graph)) {
        this.walk(graph, graphChildren, depth + 1, visited, getChildIds, ctx)
      }

      leave?.(ctx)
    })
  }
}
