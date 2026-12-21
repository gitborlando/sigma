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
    forwardCtx?: GraphTraverseContext<ExtendCtx>,
    getChildIds?: (parentId: string) => readonly string[],
  ) => {
    let stopped = false
    const stopPropagation = () => (stopped = true)

    childIds.forEach((id, index) => {
      if (stopped) return

      const doc = options.getDoc()
      const graph = doc.graphs[id]
      if (!graph) return

      const graphChildren = DocGuards.isParent(graph)
        ? getChildIds?.(graph.id)
        : undefined
      let ctxParent = parent
      if (!ctxParent && graph.type === 'node' && graph.belong.parentId) {
        const candidate = doc.graphs[graph.belong.parentId]
        if (!candidate) throw new Error(`Item not found: ${graph.belong.parentId}`)
        if (!DocGuards.isParent(candidate))
          throw new Error(`Parent not found: ${graph.belong.parentId}`)
        ctxParent = candidate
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

      let isContinue = enter?.(ctx) ?? true

      if (isContinue && graphChildren && DocGuards.isParent(graph)) {
        traverse(graph, graphChildren ?? [], depth + 1, ctx, getChildIds)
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
    traverse(undefined, ids, 0, undefined, getChildIds)
  }
}
