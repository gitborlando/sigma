import type * as S from '#doc-core/model'

export class DocGuards {
  private static isGraph(item: unknown): item is S.Graph {
    return typeof item === 'object' && item !== null && 'type' in item
  }

  static isPage(item: unknown): item is S.Page {
    return this.isGraph(item) && item.type === 'page'
  }

  static isNode(item: unknown): item is S.Node
  static isNode(
    item: unknown,
    variant: S.Node['variant'],
  ): item is Extract<S.Node, { variant: typeof variant }>
  static isNode(item: unknown, variant?: S.Node['variant']): item is S.Node {
    if (!this.isGraph(item))
      throw new Error(`DocGuards.isNode error: invalid item ${item}`)
    if (!variant) return item.type === 'node'
    return 'variant' in item && item.variant === variant
  }

  static isParent<T extends S.Parent>(item: unknown): item is T {
    if (!this.isGraph(item)) return false
    if (item.type === 'page') return true
    return (
      item.type === 'node' && (item.variant === 'frame' || item.variant === 'group')
    )
  }
}
