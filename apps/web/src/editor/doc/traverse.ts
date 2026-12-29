import { type AnyObject } from '@gitborlando/utils'
import { DocGuards } from 'src/editor/doc/guards'
import { GraphIndex } from 'src/editor/doc/graph-index'

export type GraphTraverseOptions<ExtendCtx extends AnyObject = {}> = {
  getDoc: () => S.Doc
  enter?: (ctx: GraphTraverseContext<ExtendCtx>) => boolean | void
  leave?: (ctx: GraphTraverseContext<ExtendCtx>) => void
  getChildIds?: (parentId: string) => readonly string[]
}

export type GraphTraverseContext<ExtendCtx extends AnyObject = {}> = {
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

export function createGraphTraverse<ExtendCtx extends AnyObject = {}>(
  options: GraphTraverseOptions<ExtendCtx>,
) {
  const { enter, leave } = options

  const traverse = (
    parent: S.Parent | undefined,
    childIds: readonly string[],
    depth: number,
    visited: Set<string>,
    forwardCtx?: GraphTraverseContext<ExtendCtx>,
    getChildIds?: (parentId: string) => readonly string[],
  ) => {
    let stopped = false
    const stopPropagation = () => (stopped = true)

    childIds.forEach((id, index) => {
      if (stopped || visited.has(id)) return
      visited.add(id)

      const doc = options.getDoc()
      const graph = doc.graphs[id]
      if (!graph) return

      const graphChildren = DocGuards.isParent(graph)
        ? getChildIds?.(graph.id)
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
        traverse(graph, graphChildren, depth + 1, visited, ctx, getChildIds)
      }

      leave?.(ctx)
    })
  }

  return (ids: readonly string[]) => {
    const fallbackIndex = options.getChildIds
      ? undefined
      : GraphIndex.fromGraphs(options.getDoc().graphs)
    const getChildIds =
      options.getChildIds ?? fallbackIndex!.childIds.bind(fallbackIndex)

    traverse(undefined, ids, 0, new Set(), undefined, getChildIds)
  }
}
