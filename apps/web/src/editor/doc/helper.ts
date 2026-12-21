import { Service, inject } from '@gitborlando/di-service'
import { clone, getSet, miniId } from '@gitborlando/utils'
import { Matrix, MRect } from 'src/editor/geometry'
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
  }

  static isPage = DocGuards.isPage.bind(DocGuards)
  static isNode = DocGuards.isNode.bind(DocGuards) as typeof DocGuards.isNode
  static isParent = DocGuards.isParent.bind(DocGuards) as typeof DocGuards.isParent

  static clone<T extends S.Graph>(item: T, option?: Partial<T>): T {
    const newItem = clone(item)
    newItem.id = item.type === 'page' ? `page_${miniId(8)}` : miniId(8)
    if (newItem.type === 'node') newItem.belong = { parentId: '', index: '' }
    return mergeOverrideArray(newItem, option || {}) as T
  }

  private mrectCache = new Map<ID, MRect>()

  getMRect(node: S.Node) {
    const compare = [node.width, node.height, node.matrix, node.aspectRatio]
    return getSet(this.mrectCache, node.id, () => MRect.of(node), compare)
  }

  isPageById(id: ID): boolean {
    const item = this.finder.findGraph(id)
    return DocHelper.isPage(item)
  }

  isRootFrame(id: ID): boolean {
    const node = this.finder.findGraph(id)
    return (
      DocHelper.isNode(node, 'frame') &&
      !!node.belong.parentId &&
      this.isPageById(node.belong.parentId)
    )
  }

  getChildren(parent: S.Parent) {
    return this.docIndex.childIds(parent.id).map((id) => this.finder.findNode(id))
  }

  findAncestor(id: ID | S.Node, utilFunc?: (node: S.Node) => boolean) {
    let node = typeof id === 'string' ? this.finder.findNode(id) : id
    utilFunc ||= (node: S.Node) => this.isPageById(node.belong.parentId)
    while (node.belong.parentId) {
      if (utilFunc(node)) return node
      node = this.finder.findNode(node.belong.parentId)
    }
    return node
  }

  getAncestorMatrix(node: S.Node) {
    let found: S.Graph = node
    const matrix = Matrix.identity()
    while (found.type === 'node' && found.belong.parentId) {
      found = this.finder.findParent(found.belong.parentId)
      if (found.type === 'node') matrix.prepend(getNodeRenderMatrix(found))
    }
    return matrix
  }

  getRootMatrix(node: S.Node) {
    return Matrix.of(node.matrix).prepend(this.getAncestorMatrix(node))
  }

  getWorldRenderMatrix(node: S.Node) {
    return getNodeRenderMatrix(node).prepend(this.getAncestorMatrix(node))
  }
}
