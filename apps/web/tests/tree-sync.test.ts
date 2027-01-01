import { ServiceContainer } from '@gitborlando/di-service'
import { autorun } from 'mobx'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { OrderKey } from '@sigma/doc-core'
import { EditorProjection } from 'src/editor/projection/sync'
import { LayerNodeTree } from 'src/editor/projection/layer-tree'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { RenderPipeline } from 'src/editor/render/pipeline'
import { RenderSurface } from 'src/editor/render/surface'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageCursor } from 'src/editor/stage/cursor'
import { StageEvent } from 'src/editor/stage/event'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))
vi.mock('src/editor/render/pipeline', () => ({ RenderPipeline: class {} }))
vi.mock('src/editor/render/surface', () => ({ RenderSurface: class {} }))
vi.mock('src/editor/render/elem/drawer', () => ({ ElemDrawer: class {} }))

const cleanup = new Set<() => void>()

afterEach(() => {
  for (const dispose of [...cleanup].reverse()) dispose()
  cleanup.clear()
  vi.unstubAllGlobals()
})

const setupServices = () => {
  vi.stubGlobal(
    'window',
    Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720 }),
  )
  const container = new ServiceContainer({
    yDoc: YDoc,
    index: DocIndex,
    creator: DocCreator,
    mutator: DocMutator,
    finder: DocFinder,
    helper: DocHelper,
    undo: Undo,
    drawer: ElemDrawer,
    pipeline: RenderPipeline,
    surface: RenderSurface,
    viewport: StageViewport,
    cursor: StageCursor,
    stage: StageEvent,
    guides: StageGuides,
    textEditor: StageTextEditor,
    pen: StagePen,
    select: Select,
    render: RenderTree,
    layers: LayerNodeTree,
    projection: EditorProjection,
  })
  cleanup.add(() => container.dispose())
  return {
    yDoc: container.resolve('yDoc'),
    index: container.resolve('index'),
    creator: container.resolve('creator'),
    mutator: container.resolve('mutator'),
    container,
  }
}

const fixture = (creator: DocCreator) => {
  const doc = creator.doc()
  const page = doc.graphs[doc.meta.pageIds[0]]
  assert(page.type === 'page')
  const otherPage = creator.page()
  creator.addPageToDoc(doc, otherPage)
  const first = creator.frame({ id: 'first' })
  const second = creator.frame({ id: 'second' })
  const third = creator.frame({ id: 'third' })
  const child = creator.rect({ id: 'child' })
  creator.addChild(doc, page, first)
  creator.addChild(doc, page, second)
  creator.addChild(doc, otherPage, third)
  creator.addChild(doc, first, child)
  return { doc, page, otherPage, first, second, third, child }
}

const setupDocument = () => {
  const services = setupServices()
  const graphs = fixture(services.creator)
  services.yDoc.create(graphs.doc)
  return { ...services, ...graphs }
}

const setupReplicas = async () => {
  const left = setupDocument()
  const right = setupServices()
  await right.yDoc.open('right', { persist: false })
  Y.applyUpdate(right.yDoc.yDoc, Y.encodeStateAsUpdate(left.yDoc.yDoc))
  expect(right.index.childIds(left.first.id)).toEqual([left.child.id])
  const sync = () => {
    const leftDoc = left.yDoc.yDoc
    const rightDoc = right.yDoc.yDoc
    const leftUpdate = Y.encodeStateAsUpdate(leftDoc, Y.encodeStateVector(rightDoc))
    const rightUpdate = Y.encodeStateAsUpdate(rightDoc, Y.encodeStateVector(leftDoc))
    Y.applyUpdate(rightDoc, leftUpdate)
    Y.applyUpdate(leftDoc, rightUpdate)
    expect(right.yDoc.doc).toEqual(left.yDoc.doc)
  }
  return { left, right, sync }
}

describe('live Yjs replicas', () => {
  it('converge on exactly one parent after concurrent moves into different frames', async () => {
    const { left, right, sync } = await setupReplicas()
    const { child, first, second, third } = left
    left.mutator.reparentNodes(second.id, [child])
    right.mutator.reparentNodes(third.id, [child])
    sync()

    const parent = left.index.parentOf(child.id)
    expect([second.id, third.id]).toContain(parent)
    for (const { index } of [left, right]) {
      expect(index.parentOf(child.id)).toBe(parent)
      expect(index.childIds(first.id)).toEqual([])
      expect([...index.childIds(second.id), ...index.childIds(third.id)]).toEqual([
        child.id,
      ])
    }
  })

  it('keeps belong atomic when reparenting races with a reorder in the old parent', async () => {
    const { left, right, sync } = await setupReplicas()
    const { child, first, second } = left
    const sibling = left.creator.rect({ id: 'sibling' })
    left.mutator.insertNodes(first.id, [sibling])
    sync()

    left.mutator.reparentNodes(second.id, [child])
    right.mutator.reorderNodes(first.id, [child.id], 1)
    const moved = left.index.belongOf(child.id)
    const reordered = right.index.belongOf(child.id)
    expect(moved?.parentId).toBe(second.id)
    expect(reordered?.parentId).toBe(first.id)
    expect(moved?.index).not.toBe(reordered?.index)
    sync()

    expect([moved, reordered]).toContainEqual(left.index.belongOf(child.id))
    expect(right.index.belongOf(child.id)).toEqual(left.index.belongOf(child.id))
  })

  it('converges on tie order and after inserting inside a collision', async () => {
    const { left, right, sync } = await setupReplicas()
    const parentId = left.second.id
    left.mutator.insertNodes(parentId, [left.creator.rect({ id: 'left' })])
    right.mutator.insertNodes(parentId, [right.creator.rect({ id: 'right' })])
    sync()

    for (const { index } of [left, right]) {
      expect(index.childIds(parentId)).toEqual(['left', 'right'])
      expect(index.belongOf('left')?.index).toBe(index.belongOf('right')?.index)
    }
    left.yDoc.transact(() => {
      left.mutator.insertNodes(parentId, [left.creator.rect({ id: 'middle' })], 1)
    })
    sync()

    for (const { index } of [left, right]) {
      expect(index.childIds(parentId)).toEqual(['left', 'middle', 'right'])
      expect(new Set(index.entries(parentId).map((entry) => entry.index)).size).toBe(
        3,
      )
    }
  })

  it('preserves both a belong update and a concurrent matrix update', async () => {
    const { left, right, sync } = await setupReplicas()
    const matrix = { ...left.child.matrix, tx: 20, ty: 30 }
    left.mutator.reparentNodes(left.second.id, [left.child])
    const belong = left.index.belongOf(left.child.id)
    right.mutator.setMatrix(left.child, matrix)
    sync()

    for (const { yDoc, index } of [left, right]) {
      expect(index.belongOf(left.child.id)).toEqual(belong)
      expect(yDoc.doc.graphs[left.child.id]).toMatchObject({ matrix, belong })
    }
  })
})

describe('DocMutator', () => {
  it('writes the moved node and both colliding siblings when reordering', () => {
    const { yDoc, index, creator, mutator, first, child } = setupDocument()
    const collision = OrderKey.between(child.belong.index, null)
    yDoc.transact(() => {
      for (const id of ['a', 'b']) {
        const belong = { parentId: first.id, index: collision }
        yDoc.set(['graphs', id], creator.rect({ id, belong }))
      }
    })
    const previousEntries = index.entries(first.id)
    yDoc.transact(() => mutator.reorderNodes(first.id, [child.id], 1))

    expect(index.childIds(first.id)).toEqual(['a', child.id, 'b'])
    expect(new Set(index.entries(first.id).map(({ index }) => index)).size).toBe(3)
    for (const entry of previousEntries) {
      expect(index.belongOf(entry.id)?.index).not.toBe(entry.index)
    }
  })

  it('preserves the matrix when that node is reparented in the same transaction', () => {
    const { yDoc, index, mutator, child, second } = setupDocument()
    const matrix = { ...child.matrix, tx: 27, ty: -5 }
    yDoc.transact(() => {
      mutator.setMatrix(child, matrix)
      mutator.reparentNodes(second.id, [child])
    })
    expect(index.childIds(second.id)).toEqual([child.id])
    expect(yDoc.doc.graphs[child.id]).toMatchObject({ matrix })
  })

  it('clones a frame with children in their original order under the new parent', () => {
    const { yDoc, index, mutator, creator, first, child } = setupDocument()
    mutator.insertNodes(first.id, [
      creator.ellipse({ id: 'ellipse', name: 'ellipse 42' }),
      creator.text({ id: 'text', name: 'text 42 custom' }),
    ])
    let clonedFrameId = ''
    yDoc.transact(() => {
      ;[clonedFrameId] = mutator.cloneNodes([first.id])
    })

    expect(clonedFrameId).not.toBe(first.id)
    expect(yDoc.doc.graphs[clonedFrameId].name).toBe('frame 1')
    expect(index.childIds(first.id)).toEqual([child.id, 'ellipse', 'text'])
    const clonedChildren = index.childIds(clonedFrameId)
    expect(clonedChildren.map((id) => yDoc.doc.graphs[id])).toMatchObject([
      { variant: 'rect', name: 'rect 1' },
      { variant: 'ellipse', name: 'ellipse 1' },
      { variant: 'text', name: 'text 42 custom' },
    ])
    expect(clonedChildren.map((id) => index.parentOf(id))).toEqual(
      Array(3).fill(clonedFrameId),
    )
  })

  it('scales path points and their handles when resizing', () => {
    const { yDoc, mutator, creator, page } = setupDocument()
    const point = creator.point({
      x: 2,
      y: 3,
      in: { x: -1, y: -2 },
      out: { x: 1, y: 2 },
    })
    const path = creator.path({ width: 10, height: 10, points: [point] })
    mutator.insertNodes(page.id, [path])
    yDoc.transact(() => mutator.setNodeSize(path, 20, 30))
    expect(yDoc.doc.graphs[path.id]).toMatchObject({
      width: 20,
      height: 30,
      points: [{ x: 4, y: 9, in: { x: -2, y: -6 }, out: { x: 2, y: 6 } }],
    })
  })
})

const setupTrees = () => {
  const services = setupDocument()
  const { container, page } = services
  const select = container.resolve('select')
  const render = container.resolve('render')
  const layers = container.resolve('layers')
  const projection = container.resolve('projection')
  select.selectPage(page.id)
  projection.bindDoc()
  projection.showPage()
  return { ...services, render, layers }
}

describe('layer tree rows', () => {
  it('draws guides in ancestor order and counts children even when folded', () => {
    const { creator, mutator, layers, first, second, child } = setupTrees()
    const branch = creator.frame()
    const leaf = creator.rect()
    mutator.insertNodes(first.id, [branch])
    mutator.insertNodes(branch.id, [leaf])
    layers.toggleNodeExpanded(branch.id, false)

    expect(layers.nodeInfoList).toMatchObject([
      { id: first.id, guides: [], isLast: false, hasChildren: true },
      { id: child.id, guides: [true], isLast: false, hasChildren: false },
      { id: branch.id, guides: [true], isLast: true, hasChildren: true },
      { id: second.id, guides: [], isLast: true, hasChildren: false },
    ])

    layers.toggleNodeExpanded(branch.id, true)
    expect(layers.nodeInfoList[3]).toEqual({
      id: leaf.id,
      indent: 2,
      ancestorIds: [first.id, branch.id],
      guides: [true, false],
      isLast: true,
      hasChildren: false,
    })
  })

  it('filters folded paths by name without changing the saved expansion state', () => {
    const { creator, mutator, layers, first } = setupTrees()
    const branch = creator.frame({ name: 'Controls' })
    const leaf = creator.rect({ name: 'Primary Button' })
    mutator.insertNodes(first.id, [branch, creator.rect()])
    mutator.insertNodes(branch.id, [leaf])
    layers.toggleNodeExpanded(branch.id, false)
    const beforeSearch = layers.nodeInfoList

    layers.setSearchQuery('  bUtToN  ')
    expect(layers.nodeInfoList).toMatchObject([
      { id: first.id, guides: [], isLast: true, hasChildren: true },
      { id: branch.id, guides: [false], isLast: true, hasChildren: true },
      {
        id: leaf.id,
        ancestorIds: [first.id, branch.id],
        guides: [false, false],
        isLast: true,
        hasChildren: false,
      },
    ])
    expect(layers.getNodeExpanded(branch.id)).toBe(false)

    layers.setSearchQuery('Controls')
    expect(layers.nodeInfoList).toMatchObject([
      { id: first.id, hasChildren: true },
      { id: branch.id, hasChildren: false },
    ])
    layers.setSearchQuery('   ')
    expect(layers.nodeInfoList).toEqual(beforeSearch)
    expect(layers.getNodeExpanded(first.id)).toBe(true)
    expect(layers.getNodeExpanded(branch.id)).toBe(false)
  })

  it('clears an unmatched search on reset', () => {
    const { layers, first, second } = setupTrees()
    layers.setSearchQuery('no such layer')
    expect(layers.nodeInfoList).toEqual([])

    layers.reset()
    expect(layers.searchQuery).toBe('')
    expect(layers.nodeInfoList.map(({ id }) => id)).toEqual([first.id, second.id])
  })
})

describe('incremental render and layer trees', () => {
  it('isolates changes on a background page', () => {
    const { creator, mutator, render, layers, third, first, second } = setupTrees()
    const backgroundChild = creator.rect()
    mutator.insertNodes(third.id, [backgroundChild])
    expect(render.elements.has(backgroundChild.id)).toBe(false)
    expect(render.sceneElems.map(({ id }) => id)).toEqual([first.id, second.id])
    expect(render.dirtyElems.size).toBe(0)
    expect(layers.nodeInfoList.map(({ id }) => id)).toEqual([first.id, second.id])
  })

  it('mounts a parent before its children even when the patch writes children first', () => {
    const { creator, yDoc, mutator, render, layers, index, page } = setupTrees()
    const frame = creator.frame()
    const child = creator.rect({
      belong: { parentId: frame.id, index: OrderKey.between() },
    })
    const mountOrder: string[] = []
    cleanup.add(
      render.hasDirty$.hook(() => {
        for (const id of render.elements.keys()) {
          if (!mountOrder.includes(id)) mountOrder.push(id)
        }
      }),
    )
    yDoc.transact(() => {
      mutator.addNodes([child])
      mutator.insertNodes(page.id, [frame])
    })

    expect(mountOrder.slice(-2)).toEqual([frame.id, child.id])
    expect(render.findElem(frame.id).children.map(({ id }) => id)).toEqual(
      index.childIds(frame.id),
    )
    expect(render.findElem(child.id).parent).toBe(render.findElem(frame.id))
    expect(layers.getNodeExpanded(frame.id)).toBe(true)
    expect(layers.nodeInfoList.at(-1)).toEqual({
      id: child.id,
      indent: 1,
      ancestorIds: [frame.id],
      guides: [false],
      isLast: true,
      hasChildren: false,
    })
  })

  it('marks children dirty when their top-level paint order changes', () => {
    const { mutator, render, layers, page, first, second } = setupTrees()
    const dirty = vi.fn()
    cleanup.add(render.hasDirty$.hook(dirty))
    mutator.reorderNodes(page.id, [second.id], 0)

    expect(render.sceneElems.map(({ id }) => id)).toEqual([second.id, first.id])
    expect(layers.nodeInfoList.map(({ id }) => id)).toEqual([second.id, first.id])
    expect([...render.dirtyElems].map(({ id }) => id)).toEqual([second.id, first.id])
    expect(dirty).toHaveBeenCalled()
  })

  it('moves a child between frames and keeps its Elem when deleting its old parent', () => {
    const { yDoc, mutator, render, layers, page, first, second, child } =
      setupTrees()
    const childElem = render.findElem(child.id)
    mutator.reparentNodes(second.id, [child])
    expect(render.findElem(first.id).children).toEqual([])
    expect(childElem.parent).toBe(render.findElem(second.id))
    expect(layers.getNodeExpanded(second.id)).toBe(true)

    yDoc.transact(() => {
      mutator.deleteNodeIds([second.id])
      mutator.reparentNodes(page.id, [child])
    })
    expect(render.findElem(child.id)).toBe(childElem)
    expect(childElem.parent).toBe(render.sceneRoot)
    expect(render.elements.has(second.id)).toBe(false)
    expect(layers.getNodeExpanded(second.id)).toBeUndefined()
    expect(layers.nodeInfoList.map(({ id }) => id)).toEqual([first.id, child.id])
  })

  it('mounts and unmounts an entire subtree when its frame crosses pages', () => {
    const { mutator, render, layers, index, page, otherPage, first, child } =
      setupTrees()
    mutator.reparentNodes(otherPage.id, [first])
    expect(render.elements.has(first.id)).toBe(false)
    expect(render.elements.has(child.id)).toBe(false)
    expect(layers.nodeInfoList.map(({ id }) => id)).not.toContain(first.id)
    expect(index.childIds(first.id)).toEqual([child.id])

    mutator.reparentNodes(page.id, [first])
    expect(render.findElem(first.id).parent).toBe(render.sceneRoot)
    expect(render.findElem(child.id).parent).toBe(render.findElem(first.id))
    expect(layers.nodeInfoList.map(({ id }) => id)).toContain(first.id)
  })

  it('rebuilds both trees and clears expansion on a graph reset', () => {
    const { yDoc, creator, index, render, layers, page, first } = setupTrees()
    layers.toggleNodeExpanded(first.id, true)
    const replacement = creator.rect({
      belong: { parentId: page.id, index: OrderKey.between() },
    })
    yDoc.set(['graphs'], { [page.id]: page, [replacement.id]: replacement })

    expect(index.childIds(page.id)).toEqual([replacement.id])
    expect(render.sceneElems.map(({ id }) => id)).toEqual([replacement.id])
    expect(layers.nodeInfoList.map(({ id }) => id)).toEqual([replacement.id])
    expect(layers.hasNodeExpanded).toBe(false)
    expect(layers.getNodeExpanded(first.id)).toBeUndefined()
  })

  it('skips list recomputation for changes that stay inside folded branches', () => {
    const { yDoc, creator, mutator, layers, first, child } = setupTrees()
    const nestedFrame = creator.frame()
    mutator.insertNodes(first.id, [nestedFrame])
    layers.toggleNodeExpanded(first.id, false)
    const notifyList = vi.fn()
    cleanup.add(autorun(() => notifyList(layers.nodeInfoList)))

    const hiddenChild = creator.rect()
    mutator.insertNodes(nestedFrame.id, [hiddenChild])
    yDoc.set(['graphs', child.id, 'name'], 'renamed')
    mutator.reorderNodes(first.id, [child.id], 1)
    mutator.deleteNodeIds([child.id, hiddenChild.id])

    expect(layers.getNodeExpanded(nestedFrame.id)).toBe(true)
    expect(layers.getNodeExpanded(first.id)).toBe(false)
    expect(notifyList).toHaveBeenCalledTimes(1)
  })
})
