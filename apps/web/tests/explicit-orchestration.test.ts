import { AABB } from '@gitborlando/geo'
import { getServicesProxy, ServiceContainer } from '@gitborlando/di-service'
import { AuthAPI } from 'src/global/api/auth'
import hotkeys from 'hotkeys-js'
import { Command, type ICommand } from 'src/editor/action/command'
import { HistoryAction } from 'src/editor/action/history'
import { NodeAction } from 'src/editor/action/node'
import { PageAction } from 'src/editor/action/page'
import { SelectAction } from 'src/editor/action/select'
import { Undo } from 'src/editor/action/undo'
import { ViewportAction } from 'src/editor/action/viewport'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { OrderKey } from '@sigma/doc-core'
import { Matrix } from 'src/editor/geometry'
import { DocExporter } from 'src/editor/io/exporter'
import { GraphicAsset } from 'src/editor/io/graphic-asset'
import { GraphicImporter } from 'src/editor/io/graphic-importer'
import { SvgArc } from 'src/editor/io/svg/svg-arc'
import { SvgPathParser } from 'src/editor/io/svg/svg-path-parser'
import { SvgSerializer } from 'src/editor/io/svg/svg-serializer'
import { SvgShape } from 'src/editor/io/svg/svg-shape'
import { TemplatePreview } from 'src/editor/io/template-preview'
import { EditorProjection } from 'src/editor/projection/sync'
import { LayerNodeTree } from 'src/editor/projection/layer-tree'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { RenderPipeline } from 'src/editor/render/pipeline'
import { RenderSurface } from 'src/editor/render/surface'
import { TextBreaker } from 'src/editor/render/text-break/text-breaker'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { Session, type SessionMode } from 'src/editor/session'
import { Setting } from 'src/editor/setting'
import { StageCursor } from 'src/editor/stage/cursor'
import { StageEvent } from 'src/editor/stage/event'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StageCreate } from 'src/editor/stage/interact/create'
import { StageInteract } from 'src/editor/stage/interact/interact'
import { StageMove } from 'src/editor/stage/interact/move'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageSelect } from 'src/editor/stage/interact/select'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageTransformer } from 'src/editor/stage/transformer'
import { StageViewport } from 'src/editor/stage/viewport'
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
vi.mock('src/editor/session', () => ({ Session: class {} }))
vi.mock('src/editor/io/exporter', () => ({ DocExporter: class {} }))
vi.mock('src/editor/io/graphic-importer', () => ({ GraphicImporter: class {} }))
vi.mock('src/editor/render/pipeline', () => ({ RenderPipeline: class {} }))
vi.mock('src/editor/render/surface', () => ({ RenderSurface: class {} }))
vi.mock('src/editor/render/elem/drawer', () => ({
  ElemDrawer: class {
    textBreaker = { breakText: (content: string) => [content] }
  },
}))

const setup = () => {
  vi.stubGlobal('localStorage', { getItem: () => null })
  vi.stubGlobal(
    'window',
    Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720 }),
  )
  const session: { mode: SessionMode } = { mode: 'cloud' }
  const importer = { prepareFiles: vi.fn(), prepareClipboardMarkup: vi.fn() }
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
      nodeAction: NodeAction,
      pageAction: PageAction,
      selectAction: SelectAction,
      viewportAction: ViewportAction,
      viewport: StageViewport,
      cursor: StageCursor,
      stage: StageEvent,
      guides: StageGuides,
      setting: Setting,
      transformer: StageTransformer,
      stageSelect: StageSelect,
      create: StageCreate,
      move: StageMove,
      tools: StageInteract,
      textEditor: StageTextEditor,
      pen: StagePen,
      aware: YAware,
      command: Command,
    },
    {
      providers: [
        {
          provide: AuthAPI,
          useValue: { getCachedUser: () => null, getUser: async () => null },
        },
        { provide: Session, useValue: session },
        { provide: DocExporter, useValue: {} },
        { provide: GraphicImporter, useValue: importer },
      ],
    },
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
  return { editor, page, other, text, path, session, importer }
}

describe('full canvas and safe viewport', () => {
  it('keeps physical edges in sync across resizes', () => {
    const { viewport } = setup().editor
    expect(viewport.bound).toEqual({
      left: 0,
      top: 0,
      right: 1280,
      bottom: 720,
      width: 1280,
      height: 720,
    })
    expect(viewport.inViewport({ x: 1279, y: 719 })).toBe(true)
    for (const [x, y] of [
      [0, 1],
      [1, 0],
      [1280, 1],
      [1, 720],
    ]) {
      expect(viewport.inViewport({ x, y })).toBe(false)
    }
    Object.assign(window, { innerWidth: 900, innerHeight: 600 })
    window.dispatchEvent(new Event('resize'))
    expect(viewport.bound).toMatchObject({
      right: 900,
      bottom: 600,
      width: 900,
      height: 600,
    })
    expect(viewport.inViewport({ x: 901, y: 1 })).toBe(false)
  })

  it('fits offset content in asymmetric insets and preserves the default pivot', () => {
    const { viewport, viewportAction } = setup().editor
    viewport.setSafeInsets({ left: 300, right: 260, top: 40, bottom: 80 })
    expect(viewport.safeRect).toEqual({
      left: 300,
      top: 40,
      width: 720,
      height: 600,
    })
    expect(viewport.safeCenter).toMatchObject({ x: 660, y: 340 })
    viewportAction.zoomToFit([new AABB(100, 50, 400, 250)], { animate: false })
    expect(viewport.zoom).toBe(2)
    const center = { x: 250, y: 150 }
    expect(viewport.sceneXYToClientXY(center)).toEqual(viewport.safeCenter)
    viewport.updateZoom(3)
    expect(viewport.sceneXYToClientXY(center)).toEqual(viewport.safeCenter)
    viewport.setSafeInsets({ left: 700, right: 700, top: 360, bottom: 360 })
    expect(viewport.safeRect).toMatchObject({ width: 1, height: 1 })
  })
})

const stageMouse = (type: string, x = 0, y = 0) =>
  Object.assign(new Event(type), {
    button: 0,
    clientX: x,
    clientY: y,
    movementX: x,
    movementY: y,
  }) as MouseEvent

const setupStageTools = () => {
  const { editor, text, page, other, path } = setup()
  vi.spyOn(editor.transformer, 'isPointIn').mockReturnValue(false)
  vi.stubGlobal('document', { activeElement: null })
  vi.stubGlobal('Element', class {})
  vi.stubGlobal('HTMLElement', class {})
  vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback) => draw(0))
  const surface = new EventTarget()
  Object.assign(editor.surface, {
    setCursor: vi.fn(),
    addEvent: (type: string, listener: EventListener) => {
      surface.addEventListener(type, listener)
      return () => surface.removeEventListener(type, listener)
    },
  })
  const { tools } = editor
  tools.onInteract()

  const down = (button = 0) => {
    const xy = { x: 0, y: 0 }
    const event = Object.assign(stageMouse('mousedown'), { button })
    editor.render.sceneRoot.eventHandle.triggerEvent({
      e: event,
      xy,
      globalXY: xy,
      hit: true,
      stopPropagation: vi.fn(),
      ancestors: [],
    })
    window.dispatchEvent(event)
  }
  const press = (x: number) => surface.dispatchEvent(stageMouse('mousedown', x))
  const up = () => window.dispatchEvent(stageMouse('mouseup'))
  const space = (type: 'keydown' | 'keyup') =>
    window.dispatchEvent(Object.assign(new Event(type), { code: 'Space' }))
  return {
    editor,
    textId: text.id,
    page,
    other,
    path,
    tools,
    down,
    doubleClick: () => surface.dispatchEvent(stageMouse('dblclick')),
    press,
    up,
    space,
  }
}

describe('read-only stage tools', () => {
  it('allows select and move but rejects creation and pen tools', () => {
    const { editor, tools } = setupStageTools()
    editor.yDoc.integrityReport = { status: 'corrupted', issues: [] }
    tools.setInteraction('move')
    expect(tools.interaction).toBe('move')
    tools.startCreate('rect')
    expect(tools.interaction).toBe('move')
    tools.setInteraction('create')
    expect(tools.interaction).toBe('move')
    tools.setInteraction('pen')
    expect(tools.interaction).toBe('move')
    tools.setInteraction('select')
    expect(tools.interaction).toBe('select')
  })

  it.each(['create', 'pen'] as const)('does not resume %s after panning', (tool) => {
    const { editor, tools, space } = setupStageTools()
    tools.setInteraction(tool)
    expect(tools.interaction).toBe(tool)
    space('keydown')
    expect(tools.interaction).toBe('move')
    editor.yDoc.integrityReport = { status: 'corrupted', issues: [] }
    space('keyup')
    expect(tools.interaction).toBe('select')
    expect(editor.pen.drawing).toBe(false)
  })

  it.each(['path', 'text'])('selects %s without moving or editing', (variant) => {
    const { editor, textId, path, down, doubleClick } = setupStageTools()
    const id = variant === 'path' ? path.id : textId
    const { select, stage, transformer, nodeAction, pen, yDoc } = editor
    yDoc.integrityReport = { status: 'corrupted', issues: [] }
    stage.hoverId = id
    vi.spyOn(stage, 'hitsAt').mockReturnValue([editor.render.findElem(id)])
    const move = vi.spyOn(transformer, 'onMove')
    const editText = vi.spyOn(nodeAction, 'startTextEdit')
    const editPath = vi.spyOn(pen, 'startEdit')

    select.replaceSelection({})
    down()
    expect(select.selectIds).toEqual([id])
    vi.mocked(transformer.isPointIn).mockReturnValue(true)
    down()
    select.replaceSelection({})
    doubleClick()
    expect(select.selectIds).toEqual([id])
    expect(move).not.toHaveBeenCalled()
    expect(editText).not.toHaveBeenCalled()
    expect(editPath).not.toHaveBeenCalled()
  })

  it.each([0, 2])('keeps multi-selection on box click (%i)', (button) => {
    const { editor, textId, path, down } = setupStageTools()
    const { select, selectAction, transformer, yDoc } = editor
    yDoc.integrityReport = { status: 'corrupted', issues: [] }
    select.replaceSelection({ [textId]: true, [path.id]: true })
    editor.stage.hoverId = textId
    vi.mocked(transformer.isPointIn).mockReturnValue(true)
    const move = vi.spyOn(transformer, 'onMove')
    const reselect = vi.spyOn(selectAction, 'onStageSelect')

    down(button)
    expect(select.selectIds).toEqual([textId, path.id])
    expect(move).not.toHaveBeenCalled()
    expect(reselect).not.toHaveBeenCalled()
  })

  it('discards an active text draft when the document becomes read-only', () => {
    const { editor, text } = setup()
    const { nodeAction, textEditor, yDoc } = editor
    nodeAction.startTextEdit(text.id)
    textEditor.updateDraft('unsaved text')
    expect(textEditor.editingNodeId).toBe(text.id)

    yDoc.integrityReport = { status: 'corrupted', issues: [] }
    nodeAction.commitTextEdit()
    expect(textEditor.editingNodeId).toBe('')
    textEditor.start(text.id)
    expect(textEditor.editingNodeId).toBe('')
  })

  it('still rejects direct DocMutator writes', () => {
    const { editor } = setup()
    editor.yDoc.integrityReport = { status: 'corrupted', issues: [] }
    expect(() => editor.mutator.setDocName('blocked')).toThrow(
      'Document is read-only',
    )
  })
})

describe('read-only commands', () => {
  const setupCommands = () => {
    const fixture = setup()
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { activeElement: null }),
    )
    const { nodeAction, command } = fixture.editor
    nodeAction.copySelectedNodes()
    return { ...fixture, command }
  }

  it('disables writes while keeping navigation, selection, copy and exports available', () => {
    const { editor, command } = setupCommands()
    const { undo, mutator } = editor
    undo.runStep('first', () => mutator.setDocName('first'))
    undo.runStep('second', () => mutator.setDocName('second'))
    undo.undo()
    const commands: ICommand[] = [
      ...command.copyPasteGroup,
      ...command.undoRedoGroup,
      ...command.nodeGroup,
      ...command.pageGroup,
      ...command.nodeReHierarchyGroup,
      ...command.createShapeGroup,
      ...command.fileGroup,
    ]
    const writes = [
      'paste',
      'undo',
      'redo',
      'delete',
      'create frame',
      'rename',
      'delete page',
      'move up',
      'move down',
      'move to top',
      'move to bottom',
      ...editor.create.createTypes,
      'pen',
      'save',
    ]
    const writeCommands = writes.map((name) => {
      const entry = commands.find((candidate) => candidate.name === name)
      expect(entry?.when?.(), name).toBe(true)
      return entry
    })

    editor.yDoc.integrityReport = { status: 'corrupted', issues: [] }
    for (const entry of writeCommands)
      expect(entry?.when?.(), entry?.name).toBe(false)
    const available = command.paletteCommands.map(({ name }) => name)
    expect(available).toEqual(
      expect.arrayContaining([
        'copy',
        'select',
        'move',
        'select all nodes',
        ...command.viewGroup.map(({ name }) => name),
        'export PNG 1x',
        'export PNG 2x',
        'export SVG',
        'export project JSON',
      ]),
    )
    for (const name of writes) expect(available).not.toContain(name)
  })

  it('only enables save for an unblocked cloud session', () => {
    const { editor, command, session } = setupCommands()
    const save = command.fileGroup.find(({ shortcut }) => shortcut === 'ctrl+s')
    expect(save?.when?.()).toBe(true)
    session.mode = 'draft'
    expect(save?.when?.()).toBe(false)
    session.mode = 'ephemeral'
    expect(save?.when?.()).toBe(false)
    session.mode = 'cloud'
    vi.spyOn(editor.yDoc, 'saveBlocked', 'get').mockReturnValue(true)
    expect(save?.when?.()).toBe(false)
  })

  it('ignores clipboard paste and file imports', async () => {
    const { editor, command, importer } = setupCommands()
    editor.yDoc.integrityReport = { status: 'corrupted', issues: [] }
    const paste = vi.spyOn(editor.nodeAction, 'pasteNodes')
    const insert = vi.spyOn(editor.nodeAction, 'insertGraphics')
    const event = new Event('paste', { cancelable: true })
    window.dispatchEvent(event)
    await command.importFiles([
      new File(['image'], 'test.png', { type: 'image/png' }),
    ])
    expect(event.defaultPrevented).toBe(false)
    expect(importer.prepareClipboardMarkup).not.toHaveBeenCalled()
    expect(importer.prepareFiles).not.toHaveBeenCalled()
    expect(paste).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
  })
})

describe('explicit stage tools', () => {
  it('does not bind new tool listeners after disposal', () => {
    const { editor, tools, press } = setupStageTools()
    tools.dispose()
    const addEvent = vi.spyOn(editor.surface, 'addEvent')
    tools.setInteraction('move')
    press(10)
    expect(addEvent).not.toHaveBeenCalled()
    expect(editor.move.isMoving).toBe(false)
  })

  it('finishes a creation gesture without replacing a newly selected tool', () => {
    const { editor, tools, down, up } = setupStageTools()
    tools.startCreate('rect')
    down()
    window.dispatchEvent(stageMouse('mousemove', 30, 40))
    tools.setInteraction('move')
    up()

    expect(tools.interaction).toBe('move')
    expect(editor.undo.hasActiveGesture).toBe(false)
    expect(editor.undo.stack).toMatchObject([{ description: 'create node' }])
  })

  it('commits active text before the pen tool clears the selection', () => {
    const { editor, textId, tools } = setupStageTools()
    editor.nodeAction.startTextEdit(textId)
    editor.textEditor.updateDraft('before pen')
    tools.setInteraction('pen')

    expect(editor.yDoc.doc.graphs[textId]).toMatchObject({ content: 'before pen' })
    expect(editor.select.selectIds).toEqual([])
    expect(editor.undo.stack).toMatchObject([
      { afterSelect: { selection: { [textId]: true } } },
    ])
  })

  it.each(['line', 'rect'] as const)(
    'creates a %s in one gesture before returning to select',
    (shape) => {
      const { editor, tools, down, up } = setupStageTools()
      const { undo, select, mutator, yDoc } = editor
      const insert = vi.spyOn(mutator, 'insertNodes')
      const geometry = vi.spyOn(mutator, 'setNodeGeometry')
      tools.startCreate(shape)
      expect(tools.interaction).toBe('create')
      down()
      expect(undo.hasActiveGesture).toBe(true)
      if (shape === 'line') window.dispatchEvent(stageMouse('mousemove', 30, 40))
      up()

      expect(insert).toHaveBeenCalledOnce()
      expect(geometry).toHaveBeenCalledOnce()
      expect(tools.interaction).toBe('select')
      expect(undo.hasActiveGesture).toBe(false)
      expect(undo.stack).toMatchObject([{ description: 'create node' }])
      const id = select.selectIds[0]
      const node = yDoc.doc.graphs[id]
      if (shape === 'line') {
        expect(node).toMatchObject({
          variant: 'line',
          width: 50,
          height: 0,
          points: [{ x: 0 }, { x: 50 }],
        })
      } else expect(node).toMatchObject({ variant: 'rect', width: 100, height: 100 })
      undo.undo()
      expect(yDoc.doc.graphs[id]).toBeUndefined()
    },
  )

  it('finishes pen drawing via callback and records path edits separately', () => {
    const { editor, tools, press, up } = setupStageTools()
    const { pen, mutator, undo, yDoc } = editor
    const insert = vi.spyOn(mutator, 'insertNodes')
    const geometry = vi.spyOn(mutator, 'setNodeGeometry')
    tools.setInteraction('pen')
    press(0)
    up()
    press(30)
    up()
    pen.onKeyDown({ key: 'Enter' } as KeyboardEvent)
    expect(tools.interaction).toBe('select')
    expect(insert).toHaveBeenCalledOnce()
    const id = editor.select.selectIds[0]
    pen.startEdit(id)
    pen.dragEditPoint(stageMouse('mousedown', 30), 1)
    window.dispatchEvent(stageMouse('mousemove', 60))
    up()
    pen.commitEdit()
    expect(geometry).toHaveBeenCalledOnce()
    expect(yDoc.doc.graphs[id]).toMatchObject({ width: 60 })
    expect(undo.stack).toMatchObject([
      { description: 'create path' },
      { description: 'edit path' },
    ])
    undo.undo()
    expect(yDoc.doc.graphs[id]).toMatchObject({ width: 30 })
  })

  it('returns to select if the drawing parent disappears', () => {
    const { editor, tools, press, up } = setupStageTools()
    tools.setInteraction('pen')
    const frame = editor.creator.frame()
    editor.mutator.insertNodes(editor.select.selectPageId, [frame])
    vi.spyOn(editor.stage, 'hitsAt').mockReturnValue([
      editor.render.findElem(frame.id),
    ])
    press(10)
    up()
    editor.yDoc.transact(() => editor.yDoc.delete(['graphs', frame.id]), 'remote')
    expect(tools.interaction).toBe('select')
    expect(editor.pen.drawing).toBe(false)
  })

  it('resumes the pen after drag end unless move was selected explicitly', () => {
    const { editor, tools, press, up, space } = setupStageTools()
    tools.setInteraction('pen')
    press(10)
    up()
    space('keydown')
    press(20)
    space('keyup')
    expect(tools.interaction).toBe('move')
    expect(editor.pen.drawing).toBe(true)
    up()
    expect(tools.interaction).toBe('pen')
    expect(editor.pen.draftPoints).toHaveLength(1)
    space('keydown')
    tools.setInteraction('move')
    space('keyup')
    expect(editor.pen.drawing).toBe(false)
    expect(tools.interaction).toBe('move')
  })

  it('commits active text before marquee selection without tracking the marquee', () => {
    const { editor, textId, down, up } = setupStageTools()
    const { nodeAction, textEditor, undo, select, yDoc } = editor
    nodeAction.startTextEdit(textId)
    textEditor.updateDraft('edited')
    down()
    expect(undo.stack).toMatchObject([{ description: 'edit text' }])
    expect(undo.hasActiveGesture).toBe(false)
    expect(select.selectIds).toEqual([])
    window.dispatchEvent(stageMouse('mousemove', -20, -20))
    up()
    expect(undo.stack).toHaveLength(1)
    undo.undo()
    expect(select.selectIds).toEqual([textId])
    expect(yDoc.doc.graphs[textId]).toMatchObject({ content: 'original' })
  })

  it('keeps redo across clicks, marquee, select all and page switches', () => {
    const { editor, textId, page, other, path, down, up } = setupStageTools()
    const { nodeAction, selectAction, select, undo, history, pageAction, yDoc } =
      editor
    nodeAction.renameNode(textId, 'edited')
    history.undo()
    selectAction.onStageSelect(path.id)
    expect(select.selectIds).toEqual([path.id])
    expect(undo.canRedo).toBe(true)
    down()
    window.dispatchEvent(stageMouse('mousemove', -20, -20))
    up()
    expect(undo.canRedo).toBe(true)
    nodeAction.selectAllNodes()
    expect(select.selectIds).toEqual([textId, path.id])
    expect(undo.canRedo).toBe(true)
    for (const id of [other.id, page.id, other.id]) {
      pageAction.switchPage(id, { animateViewport: false })
      expect(undo.canRedo).toBe(true)
      expect(undo.canUndo).toBe(false)
    }
    history.redo()
    expect(select.selectPageId).toBe(page.id)
    expect(editor.render.pageId).toBe(page.id)
    expect(select.selectIds).toEqual([textId])
    expect(yDoc.doc.graphs[textId].name).toBe('edited')
  })
})

describe('explicit edit boundaries', () => {
  it('cancels drafts and prunes stage references on remote deletion without writing back', () => {
    const { editor, text, path } = setup()
    const { textEditor, pen, yDoc, undo, stage } = editor
    textEditor.start(text.id)
    textEditor.updateDraft('uncommitted')
    pen.startEdit(path.id)
    stage.hoverId = text.id
    stage.hintId = path.id
    const runStep = vi.spyOn(undo, 'runStep')
    const commit = vi.spyOn(editor.nodeAction, 'commitTextEdit')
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
    expect(runStep).not.toHaveBeenCalled()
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
    expect(undo.stack).toMatchObject([{ description: 'edit text' }])
    expect(undo.stack[0].afterSelect.selection).toEqual({ [text.id]: true })
  })
})

describe('graphic IO', () => {
  it('recognizes image MIME types and SVG filenames and scales only oversized imports', () => {
    expect(GraphicAsset.isImageFile({ type: 'image/png' })).toBe(true)
    expect(GraphicAsset.isImageFile({ type: '', name: 'icon.SVG' })).toBe(true)
    expect(GraphicAsset.isImageFile({ type: 'text/plain' })).toBe(false)
    expect(GraphicAsset.fitImportScale(640, 320)).toBe(1)
    expect(GraphicAsset.fitImportScale(320, 960)).toBe(0.5)
  })

  it('converts a semicircle into two cubics and closes a relative SVG path', () => {
    const creator = new DocCreator()
    const end = { x: 20, y: 0 }
    const arc = SvgArc.toCubics({ x: 0, y: 0 }, end, 10, 10, 0, false, true)
    expect(arc).toHaveLength(2)
    expect(arc[0][2].y).toBeCloseTo(-10)
    expect(arc[1][2]).toEqual(end)

    const points = SvgPathParser.parse('M0 0a10 10 0 0 1 20 0z', creator.point)
    expect(points).toMatchObject([
      { isStart: true, out: arc[0][0] },
      { in: arc[0][1], out: arc[1][0] },
      { ...end, in: arc[1][1] },
      { x: 0, y: 0, isEnd: true },
    ])
    const shape = SvgShape.serialize(creator.path({ points }), 'fill="red"')
    expect(shape).toContain('<path d="')
    expect(shape).toContain('fill="red"')
  })

  it('exports explicit bounds and fits template previews to visible roots', () => {
    const svg = new SvgSerializer({
      roots: [],
      bounds: { x: 2, y: 3, width: 40, height: 50 },
      background: '#123456',
      textBreaker: new TextBreaker(),
      imageUrl: () => '',
    }).serialize()
    expect(svg).toContain('viewBox="2 3 40 50"')
    expect(svg).toContain('fill="#123456"')

    const creator = new DocCreator()
    const doc = creator.doc()
    const page = doc.graphs[doc.meta.pageIds[0]]
    assert(page.type === 'page')
    creator.addChild(doc, page, creator.rect({ width: 30, height: 20 }))
    creator.addChild(doc, page, creator.rect({ width: 500, visible: false }))
    expect(TemplatePreview.renderSvg(doc)).toContain('viewBox="0 0 30 20"')
  })
})

describe('node action undo boundaries', () => {
  it('keeps rendered visibility in sync through toggle, undo and redo', () => {
    const { editor, path } = setup()
    const { nodeAction, finder, render, history } = editor
    const expectVisible = (visible: boolean) => {
      expect(finder.findNode(path.id).visible).toBe(visible)
      expect(render.findElem(path.id).hidden).toBe(!visible)
    }

    expectVisible(true)
    nodeAction.toggleNodeVisible(path.id)
    expectVisible(false)
    history.undo()
    expectVisible(true)
    history.redo()
    expectVisible(false)
    nodeAction.toggleNodeVisible(path.id)
    expectVisible(true)
  })

  it.each(['page', 'frame'])('undoes an SVG insert into a %s', (parent) => {
    const { editor, page } = setup()
    const { creator, mutator, select, nodeAction, index, yDoc, undo } = editor
    const frame = creator.frame({
      matrix: Matrix.identity().translate(30, 40).plain(),
    })
    if (parent === 'frame') undo.untrack(() => mutator.insertNodes(page.id, [frame]))
    const frameId = parent === 'frame' ? frame.id : undefined
    const parentId = frameId ?? page.id
    const before = [...index.childIds(parentId)]
    const root = creator.frame({ width: 40, height: 20 })
    const child = creator.rect({
      belong: { parentId: root.id, index: OrderKey.between(null, null) },
    })

    nodeAction.insertGraphics(
      [{ root, children: [child], svg: true }],
      { x: 100, y: 100 },
      frameId,
    )
    expect(index.childIds(parentId)).toEqual([...before, root.id])
    expect(index.childIds(root.id)).toEqual([child.id])
    expect(select.selectIds).toEqual([root.id])
    expect(select.getSelectedNodes()[0].matrix).toMatchObject(
      frameId ? { tx: 50, ty: 50 } : { tx: 80, ty: 90 },
    )
    expect(undo.stack).toMatchObject([{ description: 'insert svg' }])

    undo.undo()
    expect(index.childIds(parentId)).toEqual(before)
    expect(yDoc.doc.graphs[root.id]).toBeUndefined()
    expect(yDoc.doc.graphs[child.id]).toBeUndefined()
  })

  it('inserts graphics on the current page when the drop frame is on another page', () => {
    const { editor, page, other } = setup()
    const { creator, mutator, nodeAction, index, undo } = editor
    const frame = creator.frame()
    undo.untrack(() => mutator.insertNodes(other.id, [frame]))
    const root = creator.rect()

    nodeAction.insertGraphics([{ root, children: [] }], { x: 100, y: 100 }, frame.id)

    expect(index.childIds(page.id)).toContain(root.id)
    expect(index.childIds(frame.id)).toEqual([])
  })

  it('leaves the current gesture open for empty delete and reorder commands', () => {
    const { editor } = setup()
    editor.select.clearSelect()
    editor.undo.beginGesture('pending')
    editor.nodeAction.deleteSelectedNodes()
    editor.nodeAction.reHierarchySelectedNode('up')
    expect(editor.undo.hasActiveGesture).toBe(true)
    editor.undo.finishGesture()
  })

  it('retains the copied content and fills across edits and empty copies', () => {
    const { editor, text } = setup()
    const { nodeAction, select, creator, mutator, undo } = editor
    expect(nodeAction.hasClipboard).toBe(false)
    nodeAction.pasteNodes()
    nodeAction.copySelectedNodes()
    select.clearSelect()
    nodeAction.copySelectedNodes()
    expect(nodeAction.hasClipboard).toBe(true)
    undo.untrack(() =>
      mutator.setNodeFields<S.Text>(text.id, {
        content: 'changed',
        fills: [creator.fillColor('#FF0000')],
      }),
    )
    nodeAction.pasteNodes()
    expect(undo.stack).toMatchObject([{ description: 'paste nodes: 1' }])
    expect(select.getSelectedNodes()).toMatchObject([
      { name: 'text 1', content: 'original', fills: text.fills },
    ])
  })

  it('keeps local coordinates until the source parent disappears, then uses the copied world matrix', () => {
    const { editor, page } = setup()
    const { creator, mutator, select, nodeAction, undo } = editor
    const frame = creator.frame({
      matrix: Matrix.identity().translate(30, 40).plain(),
    })
    const rect = creator.rect({ matrix: Matrix.identity().translate(3, 4).plain() })
    undo.untrack(() => {
      mutator.insertNodes(page.id, [frame])
      mutator.insertNodes(frame.id, [rect])
    })
    select.replaceSelection({ [rect.id]: true })
    nodeAction.copySelectedNodes()
    nodeAction.deleteSelectedNodes()
    nodeAction.pasteNodes()
    expect(select.getSelectedNodes()).toMatchObject([
      { matrix: rect.matrix, belong: { parentId: frame.id } },
    ])
    select.replaceSelection({ [frame.id]: true })
    nodeAction.deleteSelectedNodes()
    nodeAction.pasteNodes()
    expect(select.getSelectedNodes()).toMatchObject([
      { variant: 'rect', matrix: { tx: 33, ty: 44 }, belong: { parentId: page.id } },
    ])
  })

  it('pastes one ordered subtree across pages with independent IDs and undo steps', () => {
    const { editor, page, other } = setup()
    const { creator, mutator, select, nodeAction, index, yDoc, pageAction, undo } =
      editor
    const frame = creator.frame({ name: 'frame 90' })
    const label = creator.text({ name: 'Heading' })
    const rect = creator.rect()
    undo.untrack(() => {
      mutator.insertNodes(page.id, [frame])
      mutator.insertNodes(frame.id, [label, rect])
    })
    select.replaceSelection({ [rect.id]: true, [frame.id]: true })
    nodeAction.copySelectedNodes()
    undo.runStep('duplicate', nodeAction.altCopy)
    expect(select.getSelectedNodes()).toMatchObject([{ name: 'frame 1' }])
    expect(index.childIds(select.selectIds[0])).toHaveLength(2)
    undo.undo()
    pageAction.switchPage(other.id, { animateViewport: false })

    const paste = (number: number) => {
      nodeAction.pasteNodes()
      expect(select.getSelectedNodes()).toMatchObject([
        { name: `frame ${number}`, belong: { parentId: other.id } },
      ])
      const [root] = select.selectIds
      const children = index.childIds(root)
      expect(children.map((id) => yDoc.doc.graphs[id])).toMatchObject([
        { variant: 'text', name: 'Heading' },
        { variant: 'rect', name: `rect ${number}` },
      ])
      return [root, ...children]
    }
    const first = paste(2)
    const second = paste(3)
    expect(new Set([frame.id, label.id, rect.id, ...first, ...second]).size).toBe(9)
    undo.undo()
    expect(index.childIds(other.id)).toEqual([first[0]])
    for (const id of second) expect(yDoc.doc.graphs[id]).toBeUndefined()
    undo.undo()
    expect(index.childIds(other.id)).toEqual([])
    for (const id of first) expect(yDoc.doc.graphs[id]).toBeUndefined()
  })

  it('preserves the draft on reentry and commits it once when changing text nodes', () => {
    const { editor, page, text } = setup()
    const { nodeAction, textEditor, mutator, creator, undo, yDoc } = editor
    const nextText = creator.text()
    undo.untrack(() => mutator.insertNodes(page.id, [nextText]))
    nodeAction.startTextEdit(text.id)
    textEditor.updateDraft('edited')
    nodeAction.startTextEdit(text.id)
    expect(textEditor.draftContent).toBe('edited')
    expect(undo.canUndo).toBe(false)

    nodeAction.startTextEdit(nextText.id)
    expect(textEditor.editingNodeId).toBe(nextText.id)
    nodeAction.commitTextEdit()
    expect(yDoc.doc.graphs[text.id]).toMatchObject({ content: 'edited' })
    expect(undo.stack).toMatchObject([{ description: 'edit text' }])
    undo.undo()
    expect(yDoc.doc.graphs[text.id]).toMatchObject({ content: 'original' })
  })

  it('wraps and deletes a subtree in separate steps, restoring each selection', () => {
    const { editor, page, text, path } = setup()
    const { nodeAction, select, index, undo, mutator, yDoc } = editor
    const remove = vi.spyOn(mutator, 'deleteNodeIds')
    const updates = vi.fn()
    const unsubscribe = yDoc.onUpdate(updates)
    nodeAction.selectAllNodes()
    expect(select.selectIds).toEqual([text.id, path.id])
    expect(updates).not.toHaveBeenCalled()

    nodeAction.wrapInFrame()
    const [frameId] = select.selectIds
    expect(index.childIds(page.id)).toEqual([frameId])
    expect(index.childIds(frameId)).toEqual([text.id, path.id])
    expect(updates).toHaveBeenCalledOnce()
    nodeAction.deleteSelectedNodes()
    expect(remove).toHaveBeenCalledOnce()
    expect(index.childIds(page.id)).toEqual([])
    expect(yDoc.doc.graphs[text.id]).toBeUndefined()
    expect(yDoc.doc.graphs[path.id]).toBeUndefined()
    expect(select.selectIds).toEqual([])
    expect(updates).toHaveBeenCalledTimes(2)
    unsubscribe()

    expect(undo.stack).toHaveLength(2)
    undo.undo()
    expect(select.selectIds).toEqual([frameId])
    expect(index.childIds(frameId)).toEqual([text.id, path.id])
    undo.undo()
    expect(index.childIds(page.id)).toEqual([text.id, path.id])
    expect(select.selectIds).toEqual([text.id, path.id])
    expect(undo.canUndo).toBe(false)
    expect(updates).toHaveBeenCalledTimes(2)
  })

  it('undoes a reorder before removing the pasted clone and restoring selection', () => {
    const { editor, page, text, path } = setup()
    const { nodeAction, select, index, undo, yDoc } = editor
    nodeAction.copySelectedNodes()
    nodeAction.pasteNodes()
    const [cloneId] = select.selectIds
    expect(index.childIds(page.id)).toEqual([text.id, path.id, cloneId])
    expect(yDoc.doc.graphs[cloneId]).toMatchObject({ content: 'original' })
    nodeAction.reHierarchySelectedNode('top')
    expect(index.childIds(page.id)).toEqual([cloneId, text.id, path.id])
    expect(undo.stack).toHaveLength(2)
    undo.undo()
    expect(index.childIds(page.id)).toEqual([text.id, path.id, cloneId])
    expect(select.selectIds).toEqual([cloneId])
    undo.undo()
    expect(yDoc.doc.graphs[cloneId]).toBeUndefined()
    expect(select.selectIds).toEqual([text.id])
  })
})

describe('page and history actions', () => {
  it('skips blank page names and records a trimmed rename as one edit', () => {
    const { editor, other } = setup()
    const { pageAction, finder, undo, history } = editor
    const originalName = finder.findPage(other.id).name

    pageAction.renamePage(other.id, '  \t ')
    expect(finder.findPage(other.id).name).toBe(originalName)
    expect(undo.stack).toHaveLength(0)

    pageAction.renamePage(other.id, '  Cover page  ')
    expect(finder.findPage(other.id).name).toBe('Cover page')
    expect(undo.stack).toHaveLength(1)
    history.undo()
    expect(finder.findPage(other.id).name).toBe(originalName)
    history.redo()
    expect(finder.findPage(other.id).name).toBe('Cover page')
  })

  it('keeps the active page when removing a background page and otherwise selects the previous page', () => {
    const { editor, page, other } = setup()
    const {
      creator,
      pageAction,
      select,
      mutator,
      textEditor,
      viewport,
      projection,
      render,
      history,
      yDoc,
    } = editor
    const third = creator.page()
    const label = creator.text()
    pageAction.addPage(third)
    editor.undo.untrack(() => mutator.insertNodes(third.id, [label]))
    select.select(label.id)
    textEditor.start(label.id)
    textEditor.updateDraft('pending')
    const switchView = vi.spyOn(viewport, 'switchToPage')
    const show = vi.spyOn(projection, 'showPage')
    const commitPen = vi.spyOn(editor.pen, 'commitActiveEdit')
    pageAction.removePage(other)
    expect(yDoc.doc.meta.pageIds).toEqual([page.id, third.id])
    expect(select.selectPageId).toBe(third.id)
    expect(select.selectIds).toEqual([label.id])
    expect(render.pageId).toBe(third.id)
    expect(textEditor.draftContent).toBe('pending')
    expect(commitPen).not.toHaveBeenCalled()
    textEditor.cancel()
    history.undo()
    expect(yDoc.doc.meta.pageIds).toEqual([page.id, other.id, third.id])
    expect(select.selectPageId).toBe(third.id)
    expect(select.selectIds).toEqual([label.id])
    expect(switchView).not.toHaveBeenCalled()
    expect(show).not.toHaveBeenCalled()

    pageAction.removePage(third)
    expect(select.selectPageId).toBe(other.id)
    expect(render.pageId).toBe(other.id)
    history.undo()
    expect(select.selectPageId).toBe(third.id)
    expect(render.pageId).toBe(third.id)
    expect(select.selectIds).toEqual([label.id])
  })

  it('commits before switching page, viewport and projection without tracking', () => {
    const { editor, other, text } = setup()
    const {
      nodeAction,
      pen,
      guides,
      select,
      viewport,
      projection,
      undo,
      pageAction,
    } = editor
    const calls = [
      vi.spyOn(nodeAction, 'commitTextEdit'),
      vi.spyOn(pen, 'commitActiveEdit'),
      vi.spyOn(guides, 'clearMoveGuides'),
      vi.spyOn(select, 'selectPage'),
      vi.spyOn(viewport, 'switchToPage'),
      vi.spyOn(projection, 'showPage'),
    ]
    pageAction.switchPage(text.id)
    const cached = Matrix.identity().translate(100, 200)
    viewport.pageSceneMatrix.set(other.id, cached)
    pageAction.switchPage(other.id, { animateViewport: false })
    pageAction.switchPage(other.id)

    for (const call of calls) expect(call).toHaveBeenCalledOnce()
    const order = calls.map((call) => call.mock.invocationCallOrder[0])
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(viewport.sceneMatrix.plain()).toEqual(cached.plain())
    expect(editor.render.pageId).toBe(other.id)
    expect(undo.stack).toHaveLength(0)
  })

  it('reconciles a page addition once per undo/redo', () => {
    const { editor, page } = setup()
    const { pageAction, history, select, render, viewport, guides, projection } =
      editor
    const destination = editor.creator.page()
    pageAction.addPage(destination)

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
  })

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

const setupTransformer = () => {
  const { editor, page } = setup()
  const { transformer } = editor
  const previousAlt = hotkeys.alt
  onTestFinished(() => {
    hotkeys.alt = previousAlt
  })
  Object.assign(editor.surface, { setCursor: vi.fn() })
  vi.spyOn(editor.guides, 'snapMove').mockReturnValue({ x: 0, y: 0 })
  const { left, top } = editor.viewport.bound
  const hostEvent = { clientX: left, clientY: top } as MouseEvent
  const startMove = (alt: boolean) => {
    hotkeys.alt = alt
    transformer.onMove({ hostEvent, globalXY: { x: 0, y: 0 } })
  }
  const move = () => {
    const raf = vi.fn<(callback: FrameRequestCallback) => void>()
    vi.stubGlobal('requestAnimationFrame', raf)
    window.dispatchEvent(
      Object.assign(new Event('mousemove'), { movementX: 30, movementY: 10 }),
    )
    raf.mock.calls[0][0](0)
  }
  const release = (x = 0, y = 0) => {
    window.dispatchEvent(
      Object.assign(new Event('mouseup'), { clientX: left + x, clientY: top + y }),
    )
  }
  return { editor, page, transformer, hostEvent, startMove, move, release }
}

describe('StageTransformer gestures', () => {
  it.each(['move', 'resize', 'rotate'])(
    'ignores read-only %s before starting a gesture',
    (gesture) => {
      const { editor, transformer, hostEvent, startMove, release } =
        setupTransformer()
      const { yDoc, undo } = editor
      yDoc.integrityReport = { status: 'corrupted', issues: [] }
      const begin = vi.spyOn(undo, 'beginGesture')
      const updates = vi.fn()
      yDoc.yDoc.on('update', updates)
      if (gesture === 'move') startMove(false)
      if (gesture === 'resize') transformer.onResize(['right'], { e: hostEvent })
      if (gesture === 'rotate') transformer.onRotate(hostEvent)
      expect(undo.hasActiveGesture).toBe(false)
      window.dispatchEvent(stageMouse('mousemove', 30, 10))
      release(30, 10)
      expect(begin).not.toHaveBeenCalled()
      expect(updates).not.toHaveBeenCalled()
      expect(undo.stack).toHaveLength(0)
    },
  )

  it('recovers from a read-only Alt click before the next drag', () => {
    const { editor, transformer, startMove, move, release } = setupTransformer()
    const { select, undo, yDoc } = editor
    const startX = select.getSelectedNodes()[0].matrix.tx
    yDoc.integrityReport = { status: 'corrupted', issues: [] }
    startMove(true)
    expect(transformer.isMoving).toBe(false)
    expect(undo.hasActiveGesture).toBe(false)
    expect(undo.stack).toHaveLength(0)

    yDoc.integrityReport = undefined
    startMove(false)
    move()
    release(30, 10)
    expect(select.getSelectedNodes()[0].matrix.tx).toBe(startX + 30)
    expect(transformer.isMoving).toBe(false)
    expect(undo.hasActiveGesture).toBe(false)
    expect(undo.stack).toMatchObject([{ description: 'moved nodes' }])
    undo.undo()
    expect(select.getSelectedNodes()[0].matrix.tx).toBe(startX)
  })

  it('undoes an Alt click without dragging and restores the original selection', () => {
    const { editor, startMove, release } = setupTransformer()
    const { select, undo, yDoc } = editor
    const original = select.selectIds[0]
    startMove(true)
    release()

    const clone = select.selectIds[0]
    expect(clone).not.toBe(original)
    expect(yDoc.doc.graphs[clone]).toBeDefined()
    expect(undo.hasActiveGesture).toBe(false)
    expect(undo.stack).toHaveLength(1)
    undo.undo()
    expect(yDoc.doc.graphs[clone]).toBeUndefined()
    expect(select.selectIds).toEqual([original])
  })

  it('previews the drop frame and groups Alt copy, movement and reparenting', () => {
    const { editor, page, startMove, move, release } = setupTransformer()
    const { creator, drawer, select, undo, stage, yDoc } = editor
    const frame = creator.frame({
      matrix: Matrix.identity().shift({ x: 20, y: 0 }).plain(),
    })
    undo.untrack(() => editor.mutator.insertNodes(page.id, [frame]))
    Object.assign(drawer, {
      isPointInFrame: (_frame: S.Frame, point: { x: number; y: number }) =>
        point.x === 10 && point.y === 10,
    })
    const original = select.selectIds[0]
    startMove(true)
    const startX = select.getSelectedNodes()[0].matrix.tx
    move()
    const [clone] = select.getSelectedNodes()
    expect(clone.matrix.tx).toBe(startX + 30)
    expect(stage.hintId).toBe(frame.id)
    expect(clone.belong.parentId).toBe(page.id)
    release(30, 10)

    expect(stage.hintId).toBeUndefined()
    expect(select.getSelectedNodes()[0].belong.parentId).toBe(frame.id)
    expect(undo.stack).toMatchObject([
      { description: 'moved nodes in or out frame' },
    ])
    undo.undo()
    expect(yDoc.doc.graphs[clone.id]).toBeUndefined()
    expect(select.selectIds).toEqual([original])
  })

  it('ends an ordinary click without an empty step', () => {
    const { editor, startMove, release } = setupTransformer()
    startMove(false)
    expect(editor.undo.hasActiveGesture).toBe(true)
    release()
    expect(editor.undo.hasActiveGesture).toBe(false)
    expect(editor.undo.stack).toHaveLength(0)
  })

  describe.each(['resize', 'resizeLine', 'rotate'])('%s', (gesture) => {
    const start = () => {
      const { editor, page, transformer, hostEvent, move, release } =
        setupTransformer()
      const { creator, select, undo, mutator } = editor
      const node = gesture === 'resizeLine' ? creator.line() : creator.rect()
      undo.untrack(() => mutator.insertNodes(page.id, [node]))
      select.replaceSelection({ [node.id]: true })
      transformer.setup(select.getSelectedNodes())
      if (gesture === 'rotate') transformer.onRotate(hostEvent)
      else transformer.onResize(['right'], { e: hostEvent })
      return { editor, node, move, release }
    }

    it('writes geometry through DocMutator in a single state gesture', () => {
      const { editor, node, move, release } = start()
      const write = vi.spyOn(editor.mutator, 'setNodeGeometry')
      expect(editor.undo.hasActiveGesture).toBe(true)
      move()
      release()
      expect(write).toHaveBeenCalledOnce()
      const [changed] = editor.select.getSelectedNodes()
      if (gesture === 'rotate') expect(changed.matrix).not.toEqual(node.matrix)
      else expect(changed.width).toBeGreaterThan(node.width)
      if (changed.variant === 'line') expect(changed.points[1].x).toBe(changed.width)
      expect(editor.undo.hasActiveGesture).toBe(false)
      expect(editor.undo.stack).toMatchObject([
        { description: gesture === 'rotate' ? 'rotate nodes' : 'resize nodes' },
      ])
    })

    it('rejects read-only changes without writing to Yjs', () => {
      const { editor, move, release } = start()
      const updates = vi.fn()
      editor.yDoc.yDoc.on('update', updates)
      vi.spyOn(editor.yDoc, 'readOnly', 'get').mockReturnValue(true)
      move()
      release()
      expect(updates).not.toHaveBeenCalled()
      expect(editor.undo.hasActiveGesture).toBe(false)
      expect(editor.undo.stack).toHaveLength(0)
    })
  })
})
