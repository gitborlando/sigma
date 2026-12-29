import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { Signal } from '@gitborlando/signal'
import { DocIndex } from 'src/editor/doc/doc-index'
import type { StructureChange } from 'src/editor/doc/graph-index'
import { DocGuards } from 'src/editor/doc/guards'
import { Elem } from 'src/editor/render/elem/elem'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'

export class RenderTree extends Service {
  elements = new Map<string, Elem>()
  dirtyElems = new Set<Elem>()
  hasDirty$ = Signal.create<void>()
  private suppressDirty = false

  sceneRoot!: Elem

  get sceneElems() {
    return this.sceneRoot.children
  }

  constructor(
    private readonly select = inject(Select),
    private readonly yDoc = inject(YDoc),
    private readonly docIndex = inject(DocIndex),
  ) {
    super()
    autoBind(this)
    this.setupElems()
  }

  findElem(id: string) {
    return this.elements.get(id)!
  }

  pageFirstRender() {
    this.yDoc.observeGraphsReset()
    this.suppressDirty = true
    this.dirtyElems.clear()
    try {
      ;[...this.sceneRoot.children].forEach((child) => this.unmountNode(child.id))

      const page = this.select.getSelectedPage()
      this.docIndex.childIds(page.id).forEach((id) => this.mountBranch(id, page.id))
    } finally {
      this.suppressDirty = false
    }
  }

  onPatchRender() {
    this.effect(this.docIndex.structureChange$.hook(this.onStructureChange))
    this.effect(
      this.yDoc.flushPatch$.hook((op) => {
        const { type, keys } = op
        if (keys[0] !== GRAPHS || keys[2] === 'belong') return
        if (keys.length === 2 && (type === 'add' || type === 'remove')) return
        const id = keys[1]
        if (typeof id !== 'string' || !this.elements.has(id)) return
        const graph = this.yDoc.doc.graphs[id]
        if (graph?.type === 'node') this.updateNode(graph)
      }),
    )
  }

  private onStructureChange = (change: StructureChange) => {
    if (change.reset) return

    const selectedPageId = this.select.selectPageId
    const movedInPage = new Set(
      [...change.movedIds].filter((id) => this.isInSelectedPage(id, selectedPageId)),
    )
    for (const id of movedInPage) {
      const elem = this.elements.get(id)
      if (elem) elem.parent?.removeChild(elem)
    }

    for (const id of change.removedIds) this.unmountNode(id)
    for (const id of change.movedIds) {
      if (!movedInPage.has(id)) this.unmountNode(id)
    }

    for (const id of change.addedIds) {
      if (this.isInSelectedPage(id, selectedPageId))
        this.mountBranch(id, selectedPageId)
    }
    for (const id of movedInPage) this.mountBranch(id, selectedPageId)
    for (const parentId of change.affectedParentIds)
      this.syncChildOrder(parentId, selectedPageId)
  }

  private syncChildOrder(parentId: string, pageId: string) {
    const parent = parentId === pageId ? this.sceneRoot : this.elements.get(parentId)
    if (!parent) return

    const previousChildren = parent.children
    const children = this.docIndex.childIds(parentId).flatMap((id) => {
      const child = this.elements.get(id)
      return child ? [child] : []
    })
    parent.children = children

    children.forEach((child, index) => {
      if (child.parent === parent && previousChildren[index] === child) return
      child.parent = parent
      child.dirty()
    })
    parent.dirty()
  }

  private isInSelectedPage(id: string, selectedPageId: string) {
    const visited = new Set<string>()
    let currentId: string | undefined = id
    while (currentId && !visited.has(currentId)) {
      if (currentId === selectedPageId) return true
      visited.add(currentId)
      currentId = this.docIndex.parentOf(currentId)
    }
    return false
  }

  private mountBranch(id: string, pageId: string, visiting = new Set<string>()) {
    if (visiting.has(id) || this.elements.has(id)) return
    const graph = this.yDoc.doc.graphs[id]
    if (graph?.type !== 'node') return

    const parentId = graph.belong.parentId
    visiting.add(id)
    if (parentId !== pageId) this.mountBranch(parentId, pageId, visiting)
    const parent = parentId === pageId ? this.sceneRoot : this.elements.get(parentId)
    if (parent) {
      this.mountNode(graph, parent)
      if (DocGuards.isParent(graph))
        this.docIndex
          .childIds(id)
          .forEach((childId) => this.mountBranch(childId, pageId, visiting))
    }
    visiting.delete(id)
  }

  private setupElems() {
    this.elements.clear()
    this.sceneRoot = this.createElem('sceneRoot')
    this.sceneRoot.hitTest = () => true
    this.effect(() => {
      this.elements.clear()
      this.sceneRoot.destroy()
    })
  }

  private mountNode(node: S.Node, parent: Elem) {
    const elem = this.createElem(node.id)
    this.elements.set(node.id, elem)
    parent.addChild(elem)

    this.updateNode(node)
  }

  private updateNode(node: S.Node) {
    if (!node) return

    const elem = this.findElem(node.id)

    elem.node = node
    elem.optimize = true
    elem.dirty()

    if (node.variant === 'frame') elem.clip = true
  }

  private unmountNode(id: ID) {
    const elem = this.findElem(id)
    if (!elem) return
    ;[...elem.children].forEach((child) => {
      this.unmountNode(child.id)
    })

    elem.destroy()
    this.elements.delete(id)
  }

  private collectDirty(elem: Elem) {
    if (this.suppressDirty || elem.id === 'sceneRoot') return
    this.dirtyElems.add(elem)
    this.hasDirty$.dispatch()
  }

  private createElem(id: string) {
    return new Elem({ collectDirty: this.collectDirty }, id)
  }
}
