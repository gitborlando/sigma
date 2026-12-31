import type * as S from '#doc-core/model'

export class DocGuards {
  private static isGraph(graph: unknown): graph is S.Graph {
    return typeof graph === 'object' && graph !== null && 'type' in graph
  }

  static isPage(graph: unknown): graph is S.Page {
    return this.isGraph(graph) && graph.type === 'page'
  }

  static isNode(graph: unknown): graph is S.Node
  static isNode(
    graph: unknown,
    variant: S.Node['variant'],
  ): graph is Extract<S.Node, { variant: typeof variant }>
  static isNode(graph: unknown, variant?: S.Node['variant']): graph is S.Node {
    if (!this.isGraph(graph)) {
      throw new Error(`DocGuards.isNode error: invalid item ${graph}`)
    }
    if (!variant) return graph.type === 'node'

    return 'variant' in graph && graph.variant === variant
  }

  static isParent<T extends S.Parent>(graph: unknown): graph is T {
    if (!this.isGraph(graph)) return false
    if (graph.type === 'page') return true

    return (
      graph.type === 'node' &&
      (graph.variant === 'frame' || graph.variant === 'group')
    )
  }
}
