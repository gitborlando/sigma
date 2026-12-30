import { ServiceContainer } from '@gitborlando/di-service'
import { autorun } from 'mobx'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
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
import { YDoc, type DocumentChange } from 'src/editor/y-adapter/y-doc'
import { assert, describe, expect, it, onTestFinished, vi } from 'vitest'
import * as Y from 'yjs'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))
vi.mock('src/editor/render/pipeline', () => ({
  RenderPipeline: class {
    requestFullRender = vi.fn()
    requestRenderTopCanvas = vi.fn()
  },
}))
vi.mock('src/editor/render/surface', () => ({
  RenderSurface: class {
    clearSurface = vi.fn()
  },
}))
vi.mock('src/editor/render/elem/drawer', () => ({ ElemDrawer: class {} }))

const setup = (canvasReady = true) => {
  vi.stubGlobal(
    'window',
    Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720 }),
  )
  const container = new ServiceContainer({
    yDoc: YDoc,
    index: DocIndex,
    creator: DocCreator,
    finder: DocFinder,
    helper: DocHelper,
    mutator: DocMutator,
    projection: EditorProjection,
    render: RenderTree,
    drawer: ElemDrawer,
    pipeline: RenderPipeline,
    surface: RenderSurface,
    viewport: StageViewport,
    cursor: StageCursor,
    stage: StageEvent,
    guides: StageGuides,
    textEditor: StageTextEditor,
    pen: StagePen,
    layers: LayerNodeTree,
    select: Select,
    undo: Undo,
  })
  onTestFinished(() => {
    container.dispose()
    vi.unstubAllGlobals()
  })
  const creator = container.resolve('creator')
  const doc = creator.doc()
  const page = doc.graphs[doc.meta.pageIds[0]]
  assert(page.type === 'page')
  const other = creator.page()
  creator.addPageToDoc(doc, other)
  const frame = creator.frame({ id: 'frame' })
  const child = creator.rect({ id: 'child' })
  const background = creator.frame({ id: 'background' })
  creator.addChild(doc, page, frame)
  creator.addChild(doc, frame, child)
  creator.addChild(doc, other, background)

  const yDoc = container.resolve('yDoc')
  const select = container.resolve('select')
  const projection = container.resolve('projection')
  const render = container.resolve('render')
  const surface = container.resolve('surface')
  const pipeline = container.resolve('pipeline')
  const stage = container.resolve('stage')
  const layers = container.resolve('layers')
  yDoc.create(doc)
  select.selectPage(page.id)
  projection.bindDoc()
  if (canvasReady) {
    projection.onCanvasInited()
    vi.mocked(pipeline.requestRenderTopCanvas).mockClear()
    vi.mocked(pipeline.requestFullRender).mockClear()
    vi.mocked(surface.clearSurface).mockClear()
  } else projection.showPage()

  const applyStructure = vi.spyOn(layers, 'applyStructure')
  const calls = {
    dirty: 0,
    get top() {
      return vi.mocked(pipeline.requestRenderTopCanvas).mock.calls.length
    },
    get document() {
      return applyStructure.mock.calls.length
    },
  }
  const validStageRefs: string[][] = []
  const pruneMissing = stage.pruneMissing.bind(stage)
  vi.spyOn(stage, 'pruneMissing').mockImplementation((isValid) => {
    validStageRefs.push([frame.id, child.id, background.id].filter(isValid))
    pruneMissing(isValid)
  })
  onTestFinished(render.hasDirty$.hook(() => calls.dirty++))
  return {
    creator,
    page,
    other,
    frame,
    child,
    background,
    yDoc,
    select,
    projection,
    render,
    validStageRefs,
    calls,
    surface,
    pipeline,
    index: container.resolve('index'),
    layers,
    undo: container.resolve('undo'),
    mutator: container.resolve('mutator'),
  }
}

const replica = async (local: YDoc) => {
  const index = new DocIndex()
  const remote = new YDoc(index)
  onTestFinished(() => {
    remote.dispose()
    index.dispose()
  })
  await remote.open('remote', { persist: false })
  Y.applyUpdate(remote.yDoc, Y.encodeStateAsUpdate(local.yDoc))
  const sync = () => {
    const update = Y.encodeStateAsUpdate(
      remote.yDoc,
      Y.encodeStateVector(local.yDoc),
    )
    Y.applyUpdate(local.yDoc, update, 'remote')
  }
  return { remote, sync }
}

describe('EditorProjection', () => {
  it('keeps the bound projection when creating another document', () => {
    const { yDoc, creator, select, projection, render, calls } = setup()
    const doc = creator.doc()
    const pageId = doc.meta.pageIds[0]
    yDoc.create(doc)
    select.selectPage(pageId)
    projection.showPage()

    const rect = creator.rect({ belong: { parentId: pageId, index: 'a0' } })
    yDoc.set(['graphs', rect.id], rect)
    expect(render.findElem(rect.id).node).toBe(yDoc.doc.graphs[rect.id])
    expect(calls.document).toBe(1)
  })

  it('projects a remote insert before child and field observers see the change', async () => {
    const { yDoc, creator, frame, render, layers, index, calls } = setup()
    const { remote, sync } = await replica(yDoc)
    const rect = creator.rect({ belong: { parentId: frame.id, index: 'a1' } })
    const snapshots: boolean[][] = []
    onTestFinished(
      autorun(() => {
        snapshots.push([
          index.observedChildIds(frame.id).includes(rect.id),
          !!yDoc.observedGraph(rect.id),
          render.elements.has(rect.id),
          !!layers.getNodeExpanded(frame.id),
        ])
      }),
    )

    remote.set(['graphs', rect.id], rect)
    sync()
    expect(snapshots).toEqual([
      [false, false, false, false],
      [true, true, true, true],
    ])
    expect(render.findElem(rect.id).parent).toBe(render.findElem(frame.id))
    expect(calls).toEqual({ dirty: 1, top: 1, document: 1 })
  })

  it('updates an existing element once for nested writes in one transaction', () => {
    const { yDoc, mutator, child, render, calls } = setup()
    const elem = render.findElem(child.id)
    let updates = 0
    const dirty = elem.dirty.bind(elem)
    elem.dirty = () => {
      updates++
      dirty()
    }
    const matrix = { ...child.matrix, tx: 321 }
    yDoc.transact(() => {
      mutator.setNodeSize(child, 234, 345)
      yDoc.transact(() => mutator.setMatrix(child, matrix))
    })

    expect(updates).toBe(1)
    expect(elem.node).toBe(yDoc.doc.graphs[child.id])
    expect(elem.node).toMatchObject({ width: 234, height: 345, matrix })
    expect([...render.dirtyElems]).toEqual([elem])
    expect(calls).toEqual({ dirty: 1, top: 1, document: 1 })
  })

  it('refreshes node and clip on same-id replacement with identical belong', () => {
    const { yDoc, creator, frame, render, calls } = setup()
    const elem = render.findElem(frame.id)
    expect(elem.clip).toBe(true)
    const rect = creator.rect({ id: frame.id, belong: frame.belong })
    yDoc.transact(() => {
      yDoc.delete(['graphs', frame.id])
      yDoc.set(['graphs', rect.id], rect)
    })

    expect(render.findElem(rect.id)).toBe(elem)
    expect(elem.node).toBe(yDoc.doc.graphs[rect.id])
    expect(elem.node.variant).toBe('rect')
    expect(elem.clip).toBe(false)
    expect(calls.dirty).toBe(1)
  })

  it('keeps background-only changes off both canvases', () => {
    const { yDoc, creator, mutator, background, render, calls, pipeline, surface } =
      setup()
    yDoc.transact(() => {
      mutator.insertNodes(background.id, [creator.rect()])
      mutator.setNodeSize(background, 300, 400)
    })
    expect(render.dirtyElems.size).toBe(0)
    expect(surface.clearSurface).not.toHaveBeenCalled()
    expect(pipeline.requestFullRender).not.toHaveBeenCalled()
    expect(pipeline.requestRenderTopCanvas).not.toHaveBeenCalled()
    expect(calls).toEqual({ dirty: 0, top: 0, document: 1 })
  })

  it('rebuilds before canvas initialization on reset and drops stale references', () => {
    const {
      yDoc,
      frame,
      page,
      layers,
      render,
      select,
      validStageRefs,
      surface,
      pipeline,
      projection,
    } = setup(false)
    const oldFrame = render.findElem(frame.id)
    layers.toggleNodeExpanded(frame.id, true)
    select.replaceSelection({ frame: true, child: true })
    yDoc.set(['graphs'], { [page.id]: page, frame })

    expect(render.findElem(frame.id)).not.toBe(oldFrame)
    expect([...render.elements.keys()]).toEqual([frame.id])
    expect(layers.hasNodeExpanded).toBe(false)
    expect(select.selection).toEqual({ frame: true })
    expect(validStageRefs).toEqual([[frame.id]])
    expect(surface.clearSurface).not.toHaveBeenCalled()
    expect(pipeline.requestFullRender).not.toHaveBeenCalled()
    expect(pipeline.requestRenderTopCanvas).not.toHaveBeenCalled()

    projection.onCanvasInited()
    expect(surface.clearSurface).toHaveBeenCalledOnce()
    expect(pipeline.requestFullRender).toHaveBeenCalledOnce()
    expect(pipeline.requestRenderTopCanvas).toHaveBeenCalledOnce()
  })

  it('prunes references to descendants moved off-page by a remote peer', async () => {
    const { yDoc, frame, child, other, select, validStageRefs, render, calls } =
      setup()
    const { remote, sync } = await replica(yDoc)
    select.select(child.id)
    remote.set(['graphs', frame.id, 'belong'], { parentId: other.id, index: 'a1' })
    sync()

    expect(select.selection).toEqual({})
    expect(validStageRefs).toEqual([[]])
    expect(render.elements.size).toBe(0)
    expect(calls).toEqual({ dirty: 1, top: 1, document: 1 })
  })

  it('falls back to the first valid page on remote deletion, then clears the last scene', async () => {
    const {
      yDoc,
      page,
      other,
      child,
      frame,
      background,
      select,
      validStageRefs,
      render,
      layers,
    } = setup()
    const { remote, sync } = await replica(yDoc)
    select.select(child.id)
    remote.transact(() => {
      remote.delete(['graphs', page.id])
      remote.set(['meta', 'pageIds'], ['missing', frame.id, other.id])
    })
    sync()
    expect(select.getSnapshot()).toEqual({ selectPageId: other.id, selection: {} })
    expect(validStageRefs).toEqual([[background.id]])
    expect([...render.elements.keys()]).toEqual([background.id])

    remote.delete(['graphs', other.id])
    sync()
    expect(select.selectPageId).toBe('')
    expect(render.sceneElems).toEqual([])
    expect(layers.nodeInfoList).toEqual([])
  })

  it('projects only the restored page and selection on cross-page undo and redo', () => {
    const {
      yDoc,
      projection,
      render,
      select,
      undo,
      page,
      other,
      child,
      background,
      calls,
    } = setup()
    select.select(child.id)
    undo.setup()
    undo.runStep('remove and switch', () => {
      yDoc.transact(() => yDoc.delete(['graphs', child.id]))
      expect(calls.top).toBe(1)
      select.selectPage(other.id)
      select.select(background.id)
      projection.showPage()
    })

    const scenes: string[][] = []
    const pageFirstRender = render.pageFirstRender.bind(render)
    vi.spyOn(render, 'pageFirstRender').mockImplementation(() => {
      scenes.push([select.selectPageId, ...select.selectIds])
      pageFirstRender()
    })
    undo.undo()
    expect(scenes).toEqual([[page.id, child.id]])
    expect(render.elements.has(child.id)).toBe(true)
    expect(select.selection).toEqual({ child: true })
    undo.redo()
    expect(scenes).toEqual([
      [page.id, child.id],
      [other.id, background.id],
    ])
    expect([...render.elements.keys()]).toEqual([background.id])
    expect(calls.top).toBe(4)
  })

  it('ignores selection-only steps without a synthetic document projection', () => {
    const { select, child, undo, calls } = setup()
    select.select(child.id)
    undo.setup()
    undo.runStep('clear', select.clearSelect)
    expect(undo.stack).toEqual([])
    undo.undo()
    expect(select.selection).toEqual({})
    undo.redo()
    expect(select.selection).toEqual({})
    expect(calls).toEqual({ dirty: 0, top: 0, document: 0 })
  })

  it('keeps asynchronous image dirtiness independent of document batches', async () => {
    const { render, child, calls, yDoc } = setup(false)
    yDoc.set(['graphs', child.id, 'width'], 555)
    expect(calls).toEqual({ dirty: 1, top: 0, document: 1 })
    render.dirtyElems.clear()
    const elem = render.findElem(child.id)
    await Promise.resolve().then(() => elem.dirty())
    expect([...render.dirtyElems]).toEqual([elem])
    expect(calls.dirty).toBe(2)
  })
})

describe('YDoc projection port', () => {
  it('merges nested scopes after updating the index and before notifying observers', () => {
    const { yDoc, projection, child, page, other, mutator, index } = setup()
    projection.dispose()
    const changes: DocumentChange[] = []
    const observations: number[] = []
    yDoc.attachProjection((change) => changes.push(change))
    onTestFinished(
      autorun(() => {
        index.observedChildIds(other.id)
        yDoc.observedGraphField(child.id, 'belong')
        observations.push(changes.length)
      }),
    )
    const result = yDoc.runProjectionScope(() => {
      mutator.reparentNodes(page.id, [child])
      expect(index.parentOf(child.id)).toBe(page.id)
      yDoc.runProjectionScope(() => mutator.reparentNodes(other.id, [child]))
      expect(index.parentOf(child.id)).toBe(other.id)
      expect(changes).toHaveLength(0)
      return 42
    })
    expect(result).toBe(42)
    expect(observations).toEqual([0, 1])
    expect(changes).toHaveLength(1)
    expect(changes[0].patches).toHaveLength(2)
    expect(changes[0].structure.previousParents.get(child.id)).toBe('frame')
    expect(changes[0].structure.movedIds).toEqual(new Set([child.id]))
  })

  it('rejects duplicate bindings and releases them on detach, rebind and disposal', () => {
    const { yDoc, projection, creator, child, index } = setup()
    const changes: DocumentChange[] = []
    const receive = (change: DocumentChange) => changes.push(change)
    projection.bindDoc()
    expect(() => yDoc.attachProjection(receive)).toThrow(/already attached/)
    projection.dispose()
    const release = yDoc.attachProjection(receive)
    release()
    yDoc.attachProjection(receive)
    release()
    yDoc.transact(() => yDoc.delete(['graphs', child.id]), 'custom')
    expect(changes.map(({ origin }) => origin)).toEqual(['custom'])
    expect(index.parentOf(child.id)).toBeUndefined()

    const oldPlain = yDoc.plain
    yDoc.create(creator.doc())
    expect(() => yDoc.attachProjection(receive)).toThrow(/already attached/)
    oldPlain.set(['meta', 'name'], 'old')
    expect(changes).toHaveLength(1)
    yDoc.dispose()
    const detach = yDoc.attachProjection(receive)
    detach()
  })
})
