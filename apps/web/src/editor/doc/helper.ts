import { Service, inject } from '@gitborlando/di-service'
import { clone, miniId } from '@gitborlando/utils'
import { lru } from 'tiny-lru'
import { type IMRect, Matrix, MRect } from 'src/editor/geometry'
import { getNodeRenderMatrix } from 'src/editor/geometry/matrix'
import { mergeOverrideArray } from 'src/shared/export'
import { DocFinder } from 'src/editor/doc/finder'
import { DocGuards } from 'src/editor/doc/guards'
import { DocIndex } from 'src/editor/doc/doc-index'

export class DocHelper extends Service {
  constructor(
    private readonly finder = inject(DocFinder),
    private readonly docIndex = inject(DocIndex),
  ) {
    super()
    this.effect(() => this.mrectCache.clear())
  }

  static clone<T extends S.Graph>(item: T, option?: Partial<T>): T {
    const newItem = clone(item)
    newItem.id = item.type === 'page' ? `page_${miniId(8)}` : miniId(8)
    if (newItem.type === 'node') newItem.belong = { parentId: '', index: '' }
    return mergeOverrideArray(newItem, option || {}) as T
  }

  private readonly mrectCache = lru<IMRect & { mrect: MRect }>(2000)

  getMRect(node: S.Node) {
    const { id, width, height, matrix, aspectRatio } = node
    const cached = this.mrectCache.get(id)
    if (
      cached &&
      cached.width === width &&
      cached.height === height &&
      cached.matrix === matrix &&
      cached.aspectRatio === aspectRatio
    ) {
      return cached.mrect
    }

    const mrect = MRect.of(node)
    this.mrectCache.set(id, { width, height, matrix, aspectRatio, mrect })
    return mrect
  }

  isPageById(id: ID): boolean {
    const item = this.finder.findGraph(id)
    return DocGuards.isPage(item)
  }

  isRootFrame(id: ID): boolean {
    const node = this.finder.findGraph(id)
    return (
      DocGuards.isNode(node, 'frame') &&
      !!node.belong?.parentId &&
      this.isPageById(node.belong.parentId)
    )
  }

  getChildren(parent: S.Parent) {
    return this.docIndex.childIds(parent.id).map((id) => this.finder.findNode(id))
  }

  findAncestor(id: ID | S.Node, utilFunc?: (node: S.Node) => boolean) {
    let node = typeof id === 'string' ? this.finder.findNode(id) : id
    const visited = new Set([node.id])

    while (node.belong?.parentId) {
      if (utilFunc?.(node)) return node

      const parent = this.readParent(node, visited)
      if (!parent || parent.type === 'page') break
      node = parent
    }

    return node
  }

  getAncestorMatrix(node: S.Node) {
    const visited = new Set([node.id])
    const matrix = Matrix.identity()

    while (node.belong?.parentId) {
      const parent = this.readParent(node, visited)
      if (!parent || parent.type === 'page') break

      matrix.prepend(getNodeRenderMatrix(parent))
      node = parent
    }

    return matrix
  }

  private readParent(node: S.Node, visited: Set<string>) {
    const { parentId } = node.belong
    if (visited.has(parentId)) return
    visited.add(parentId)

    try {
      return this.finder.findParent(parentId)
    } catch {
      // DocFinder throws for missing and non-container parents.
      return undefined
    }
  }

  getRootMatrix(node: S.Node) {
    return Matrix.of(node.matrix).prepend(this.getAncestorMatrix(node))
  }

  getWorldRenderMatrix(node: S.Node) {
    return getNodeRenderMatrix(node).prepend(this.getAncestorMatrix(node))
  }
}
