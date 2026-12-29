import { getServicesProxy, ServiceContainer } from '@gitborlando/di-service'
import { AuthAPI } from '@sigma/api'
import { HistoryAction } from 'src/editor/action/history'
import { PageAction } from 'src/editor/action/page'
import { SelectAction } from 'src/editor/action/select'
import { Undo } from 'src/editor/action/undo'
import { ViewportAction } from 'src/editor/action/viewport'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { Matrix } from 'src/editor/geometry'
import { EditorProjection } from 'src/editor/projection'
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
import { LayerNodeTree } from 'src/editor/workbench/layer/node-tree'
import { LayerPageList } from 'src/editor/workbench/layer/page-list'
import { YAware } from 'src/editor/y-adapter/y-aware'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { assert, describe, expect, it, onTestFinished, vi } from 'vitest'
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
} from 'y-protocols/awareness.js'
import * as Y from 'yjs'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))
vi.mock('src/editor/render/pipeline', () => ({ RenderPipeline: class {} }))
vi.mock('src/editor/render/surface', () => ({ RenderSurface: class {} }))
vi.mock('src/editor/render/elem/drawer', () => ({
  ElemDrawer: class {
    textBreaker = { breakText: (content: string) => [content] }
  },
}))

const setup = () => {
  vi.stubGlobal(
    'window',
    Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720 }),
  )
  const container = new ServiceContainer(
    {
      yDoc: YDoc,
      creator: DocCreator,
      index: DocIndex,
      finder: DocFinder,
      helper: DocHelper,
      mutator: DocMutator,
      projection: EditorProjection,
      render: RenderTree,
      layers: LayerNodeTree,
      drawer: ElemDrawer,
      pipeline: RenderPipeline,
      surface: RenderSurface,
      select: Select,
      undo: Undo,
      history: HistoryAction,
      pageAction: PageAction,
      selectAction: SelectAction,
      viewportAction: ViewportAction,
      viewport: StageViewport,
      cursor: StageCursor,
      stage: StageEvent,
      guides: StageGuides,
      textEditor: StageTextEditor,
      pen: StagePen,
      aware: YAware,
    },
    { providers: [{ provide: AuthAPI, useValue: { getExistedUser: () => null } }] },
  )
  onTestFinished(() => {
    container.dispose()
    vi.unstubAllGlobals()
  })
  const editor = getServicesProxy(container)
  const { creator, yDoc, select, projection, undo } = editor
  const doc = creator.doc()
  const page = doc.graphs[doc.meta.pageIds[0]]
  assert(page.type === 'page')
  const other = creator.page()
  creator.addPageToDoc(doc, other)
  const text = creator.text({ content: 'original' })
  const path = creator.path({ points: [creator.point(), creator.point({ x: 20 })] })
  creator.addChild(doc, page, text)
  creator.addChild(doc, page, path)
  yDoc.create(doc)
  select.selectPage(page.id)
  select.select(text.id)
  undo.setup()
  projection.bindDoc()
  projection.showPage()
  return { editor, page, other, text, path }
}

describe('explicit edit boundaries', () => {
  it('cancels drafts and prunes stage references on remote deletion without writing back', () => {
    const { editor, text, path } = setup()
    const { textEditor, pen, yDoc, undo, stage } = editor
    textEditor.start(text.id)
    textEditor.updateDraft('uncommitted')
    pen.startEdit(path.id)
    stage.hoverId = text.id
    stage.hintId = path.id
    const track = vi.spyOn(undo, 'track')
    const commit = vi.spyOn(textEditor, 'commit')
    const commitPath = vi.spyOn(pen, 'commitEdit')
    const updates = vi.fn()
    yDoc.yDoc.on('update', updates)

    yDoc.transact(() => {
      yDoc.delete(['graphs', text.id])
      yDoc.delete(['graphs', path.id])
    }, 'remote')
    expect(updates).toHaveBeenCalledOnce()
    expect(textEditor.editingNodeId).toBe('')
    expect(textEditor.draftContent).toBe('')
    expect(pen.isActive).toBe(false)
    expect(pen.draftPoints).toEqual([])
    expect(stage.hoverId).toBeUndefined()
    expect(stage.hintId).toBeUndefined()
    expect(commit).not.toHaveBeenCalled()
    expect(commitPath).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
  })

  it('commits the draft before selecting a different node, not on reselection', () => {
    const { editor, text, path } = setup()
    const { textEditor, selectAction, yDoc, undo, select } = editor
    textEditor.start(text.id)
    textEditor.updateDraft('edited')
    selectAction.replaceSelection({ [text.id]: true })
    expect(textEditor.editingNodeId).toBe(text.id)
    selectAction.onPanelSelect(path.id)

    expect(textEditor.editingNodeId).toBe('')
    expect(yDoc.doc.graphs[text.id]).toMatchObject({ content: 'edited' })
    expect(select.selection).toEqual({ [path.id]: true })
    expect(undo.stack.map((step) => step.type)).toEqual(['state', 'client'])
    expect(undo.stack[0].afterSelect.selection).toEqual({ [text.id]: true })
  })
})

describe('page and history actions', () => {
  it('commits, clears guides, switches selection and viewport, renders, then tracks', () => {
    const { editor, other, text } = setup()
    const {
      textEditor,
      pen,
      guides,
      select,
      viewport,
      projection,
      undo,
      pageAction,
    } = editor
    const calls = [
      vi.spyOn(textEditor, 'commit'),
      vi.spyOn(pen, 'commitActiveEdit'),
      vi.spyOn(guides, 'clearMoveGuides'),
      vi.spyOn(select, 'selectPage'),
      vi.spyOn(viewport, 'switchToPage'),
      vi.spyOn(projection, 'showPage'),
      vi.spyOn(undo, 'track'),
    ]
    pageAction.switchPage(text.id)
    const cached = Matrix.identity().translate(100, 200)
    viewport.pageSceneMatrix.set(other.id, cached)
    pageAction.switchPage(other.id, { trackUndo: true, animateViewport: false })
    pageAction.switchPage(other.id, { trackUndo: true })

    for (const call of calls) expect(call).toHaveBeenCalledOnce()
    const order = calls.map((call) => call.mock.invocationCallOrder[0])
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(viewport.sceneMatrix.plain()).toEqual(cached.plain())
    expect(editor.render.pageId).toBe(other.id)
    expect(undo.stack[0].type).toBe('client')
  })

  it.each(['client', 'document'])(
    'reconciles a %s page change once per undo/redo',
    (kind) => {
      const { editor, page, other } = setup()
      const { pageAction, history, select, render, viewport, guides, projection } =
        editor
      const destination = kind === 'client' ? other : editor.creator.page()
      if (kind === 'client')
        pageAction.switchPage(destination.id, { trackUndo: true })
      else pageAction.addPage(destination)

      const switchView = vi.spyOn(viewport, 'switchToPage')
      const clear = vi.spyOn(guides, 'clearMoveGuides')
      const show = vi.spyOn(projection, 'showPage')
      history.undo()
      expect(select.selectPageId).toBe(page.id)
      expect(render.pageId).toBe(page.id)
      history.redo()
      expect(select.selectPageId).toBe(destination.id)
      expect(render.pageId).toBe(destination.id)
      expect(switchView.mock.calls).toEqual([
        [page.id, { animate: true }],
        [destination.id, { animate: true }],
      ])
      expect(clear).toHaveBeenCalledTimes(2)
      expect(show).toHaveBeenCalledTimes(2)
    },
  )

  it('keeps an active text edit separate from adding or deleting a page', () => {
    const { editor, page, text } = setup()
    const { pageAction, textEditor, history, yDoc } = editor
    textEditor.start(text.id)
    textEditor.updateDraft('before add')
    pageAction.addPage()
    history.undo()
    expect(yDoc.doc.meta.pageIds).toHaveLength(2)
    expect(yDoc.doc.graphs[text.id]).toMatchObject({ content: 'before add' })
    textEditor.start(text.id)
    textEditor.updateDraft('before delete')
    pageAction.removePage(page)
    history.undo()
    expect(yDoc.doc.graphs[text.id]).toMatchObject({ content: 'before delete' })
    history.undo()
    expect(yDoc.doc.graphs[text.id]).toMatchObject({ content: 'before add' })
  })

  it('restores the snapshot page and viewport even without document changes', () => {
    const { editor, other } = setup()
    const { history, render, viewport, yDoc } = editor
    const sceneMatrix = Matrix.identity().translate(50, 60)
    const cancel = vi.spyOn(viewport, 'cancelAnimation')
    history.restoreSnapshot({
      doc: yDoc.doc,
      select: { selectPageId: other.id, selection: {} },
      sceneMatrix,
    })
    expect(cancel).toHaveBeenCalledOnce()
    expect(viewport.sceneMatrix.plain()).toEqual(sceneMatrix.plain())
    expect(render.pageId).toBe(other.id)
  })
})

const setupAwareness = () => {
  const { editor, page, other, path } = setup()
  const local = new Awareness(editor.yDoc.yDoc)
  const remoteDoc = new Y.Doc()
  const remote = new Awareness(remoteDoc)
  onTestFinished(() => remoteDoc.destroy())
  editor.aware.init({ clientId: local.clientID, awareness: local })
  const sync = () =>
    applyAwarenessUpdate(
      local,
      encodeAwarenessUpdate(remote, [remote.clientID]),
      'remote',
    )
  remote.setLocalState({
    selectPageId: page.id,
    sceneMatrix: Matrix.identity().plain(),
  })
  sync()
  return { editor, local, remote, sync, page, other, path }
}

describe('collaboration', () => {
  it('broadcasts local selection and page changes through awareness fields', () => {
    const { editor, local, other, path } = setupAwareness()
    const broadcast = vi.spyOn(local, 'setLocalStateField')
    editor.selectAction.onPanelSelect(path.id)
    expect(broadcast).toHaveBeenCalledWith('selection', { [path.id]: true })
    editor.pageAction.switchPage(other.id)
    expect(broadcast).toHaveBeenCalledWith('selectPageId', other.id)
    expect(local.getLocalState()).toMatchObject({
      selection: {},
      selectPageId: other.id,
    })
  })

  it('notifies only on changes to the followed view without applying them itself', () => {
    const { editor, remote, sync, page, other } = setupAwareness()
    const receive = vi.fn()
    const detach = editor.aware.onObservedViewChange(receive)
    remote.setLocalStateField('selectPageId', other.id)
    sync()
    editor.aware.setObservingClient(remote.clientID)
    remote.setLocalStateField('cursor', { x: 10, y: 20 })
    sync()
    expect(receive).not.toHaveBeenCalled()
    const matrix = Matrix.identity().translate(5, 6).plain()
    remote.setLocalStateField('sceneMatrix', matrix)
    sync()
    expect(receive).toHaveBeenCalledWith({ pageId: other.id, matrix })
    expect(editor.select.selectPageId).toBe(page.id)
    expect(editor.viewport.sceneMatrix.plain()).toEqual(Matrix.identity().plain())
    remote.setLocalStateField('selectPageId', page.id)
    sync()
    expect(receive).toHaveBeenLastCalledWith({ pageId: page.id, matrix })
    detach()
    remote.setLocalStateField('selectPageId', other.id)
    sync()
    expect(receive).toHaveBeenCalledTimes(2)
  })

  it('applies a valid peer view immediately and cancels on a second click', () => {
    const { editor, other, remote, sync, page } = setupAwareness()
    const { viewport, viewportAction, aware, render, undo } = editor
    const animate = vi.spyOn(viewport, 'animateTo').mockImplementation(() => {})
    const matrix = Matrix.identity().translate(80, 90)
    remote.setLocalState({ selectPageId: other.id, sceneMatrix: matrix.plain() })
    sync()
    viewportAction.followClient(String(remote.clientID))
    expect(render.pageId).toBe(other.id)
    expect(animate.mock.calls[0][0].plain()).toEqual(matrix.plain())
    expect(undo.canUndo).toBe(false)

    viewportAction.applyObservedView({
      pageId: page.id,
      matrix: { ...matrix, a: 0 },
    })
    viewportAction.applyObservedView({
      pageId: page.id,
      matrix: { ...matrix, tx: Infinity },
    })
    viewportAction.applyObservedView({ pageId: 'missing', matrix })
    expect(animate).toHaveBeenCalledOnce()
    expect(render.pageId).toBe(other.id)
    const cancel = vi.spyOn(viewport, 'cancelAnimation')
    viewportAction.followClient(remote.clientID)
    expect(aware.observingClientId).toBeUndefined()
    expect(cancel).toHaveBeenCalledOnce()
  })
})

it('preserves the resized page list height across collapse and expansion', () => {
  const list = new LayerPageList()
  onTestFinished(() => list.dispose())
  expect(list.panelHeight).toBe(200)
  list.panelHeight = 310
  list.isCollapsed = true
  expect(list.panelHeight).toBe(32)
  list.isCollapsed = false
  expect(list.panelHeight).toBe(310)
})
