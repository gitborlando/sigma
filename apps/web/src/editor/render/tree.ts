import { Service, inject } from '@gitborlando/di-service'
import { Signal } from '@gitborlando/signal'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { createGraphTraverse } from 'src/editor/doc/traverse'
import { Select } from 'src/editor/select'
import type { YDocPatch } from 'src/editor/y-adapter/y-doc'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'
import { Elem } from 'src/editor/render/elem/elem'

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
    private readonly docFinder = inject(DocFinder),
    private readonly docHelper = inject(DocHelper),
    private readonly select = inject(Select),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(this)
    this.setupElems()
  }

  findElem(id: string) {
    return this.elements.get(id)!
  }

  pageFirstRender() {
    this.suppressDirty = true
    this.dirtyElems.clear()
    try {
      ;[...this.sceneRoot.children].forEach((child) => this.unmountNode(child.id))

      createGraphTraverse({
        getDoc: () => this.yDoc.doc,
        enter: ({ graph }) => {
          if (!DocHelper.isNode(graph)) return false
          this.render('add', [GRAPHS, graph.id])
        },
      })(this.select.getSelectedPage().childIds)
    } finally {
      this.suppressDirty = false
    }
  }

  onPatchRender() {
    this.effect(
      this.yDoc.flushPatch$.hook((op) => {
        const { type, keys } = op
        if (keys[2] === 'childIds') this.reHierarchy(op)
        else this.render(type, keys as string[])
      }),
    )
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

  private render(op: YDocPatch['type'], keys: string[]) {
    if (keys[0] !== GRAPHS) return

    const id = keys[1]

    switch (true) {
      case op === 'add' && keys.length === 2:
        if (this.docHelper.isPageById(id)) break
        this.mountNode(this.docFinder.findNode(id))
        break
      case op === 'remove' && keys.length === 2:
        this.unmountNode(id)
        break
      default:
        const graph = this.yDoc.doc.graphs[id]
        if (graph?.type === 'node') this.updateNode(graph)
        break
    }
  }

  private mountNode(node: S.Node) {
    const parent = this.elements.get(node.parentId) || this.sceneRoot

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

  private reHierarchy(patch: YDocPatch) {
    const id = patch.keys[1] as ID
    const parentNode = this.yDoc.doc.graphs[id]
    if (!parentNode || !DocHelper.isParent(parentNode)) return

    const parent = this.findElem(id) || this.sceneRoot
    const nextChildren: Elem[] = []

    parentNode.childIds.forEach((childId) => {
      const childElem = this.findElem(childId)
      if (!childElem) return

      if (childElem.parent && childElem.parent !== parent) {
        childElem.parent.removeChild(childElem)
      }

      childElem.parent = parent
      childElem.dirty()
      nextChildren.push(childElem)
    })

    parent.children = nextChildren
    parent.dirty()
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
