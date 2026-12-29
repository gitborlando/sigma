import { ServiceContainer } from '@gitborlando/di-service'
import { AuthAPI, FileAPI, RealtimeAPI } from '@sigma/api'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { DocIntegrity } from 'src/editor/doc/integrity'
import { DocMutator } from 'src/editor/doc/mutator'
import { createGraphTraverse } from 'src/editor/doc/traverse'
import { EditorProjection } from 'src/editor/projection'
import { Select } from 'src/editor/select'
import { Session } from 'src/editor/session'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { YDocCodec } from 'src/editor/y-adapter/y-doc-codec'
import { YSync } from 'src/editor/y-adapter/y-sync'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))

// Session runs the real open/save lifecycle without mounting a browser canvas.
const { CanvasStub } = vi.hoisted(() => ({ CanvasStub: class {} }))
vi.mock('src/editor/action/exporter', () => ({ DocExporter: CanvasStub }))
vi.mock('src/editor/action/image-import', () => ({ ImageImport: CanvasStub }))
vi.mock('src/editor/action/viewport', () => ({ ViewportAction: CanvasStub }))
vi.mock('src/editor/render/surface', () => ({ RenderSurface: CanvasStub }))
vi.mock('src/editor/render/pipeline', () => ({ RenderPipeline: CanvasStub }))
vi.mock('src/editor/render/top-overlay', () => ({ TopOverlay: CanvasStub }))
vi.mock('src/editor/render/tree', () => ({ RenderTree: CanvasStub }))
vi.mock('src/editor/stage/interact/interact', () => ({ StageInteract: CanvasStub }))
vi.mock('src/editor/stage/interact/move', () => ({ StageMove: CanvasStub }))
vi.mock('src/editor/stage/interact/pen', () => ({ StagePen: CanvasStub }))
vi.mock('src/editor/stage/text-editor', () => ({ StageTextEditor: CanvasStub }))
vi.mock('src/editor/stage/viewport', () => ({ StageViewport: CanvasStub }))
vi.mock('src/editor/stage/cursor', () => ({ StageCursor: CanvasStub }))
vi.mock('src/editor/stage/event', () => ({ StageEvent: CanvasStub }))
vi.mock('src/editor/stage/guide-state', () => ({ StageGuides: CanvasStub }))
vi.mock('src/editor/stage/transformer', () => ({ StageTransformer: CanvasStub }))
vi.mock('src/editor/workbench/layer/node-tree', () => ({
  LayerNodeTree: CanvasStub,
}))
vi.mock('src/editor/y-adapter/y-aware', () => ({ YAware: CanvasStub }))

const cleanup: (() => void)[] = []

afterEach(() => {
  for (const dispose of cleanup.splice(0).reverse()) dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const creator = new DocCreator()

const fixture = () => {
  const doc = creator.doc()
  const page = doc.graphs[doc.meta.pageIds[0]]
  assert(page.type === 'page')

  const frame = creator.frame({ id: 'frame' })
  const group = creator.group({ id: 'group' })
  const rect = creator.rect({ id: 'rect' })

  creator.addChild(doc, page, frame)
  creator.addChild(doc, frame, group)
  creator.addChild(doc, group, rect)
  return { doc, page, frame, group, rect }
}

const createDocument = (doc: S.Doc) => {
  const index = new DocIndex()
  const yDoc = new YDoc(index)
  cleanup.push(
    () => index.dispose(),
    () => yDoc.dispose(),
  )

  yDoc.create(doc)
  return { yDoc, index, mutator: new DocMutator(yDoc, creator, index) }
}

const repairableFixture = () => {
  const { doc, page } = fixture()
  const other = creator.page()

  creator.addPageToDoc(doc, other)
  creator.addChild(doc, other, creator.rect())
  doc.meta.pageIds = ['missing', page.id, 'frame', page.id]
  return {
    doc,
    expected: { ...doc, meta: { ...doc.meta, pageIds: [page.id, other.id] } },
  }
}

describe('DocIntegrity', () => {
  it('leaves a healthy document writable without emitting updates', () => {
    const { doc } = fixture()

    const { yDoc } = createDocument(doc)
    const updated = vi.fn()
    yDoc.yDoc.on('update', updated)

    expect(yDoc.checkIntegrity()).toEqual({ status: 'healthy', issues: [] })
    expect(yDoc.readOnly).toBe(false)
    expect(yDoc.saveBlocked).toBe(false)
    expect(updated).not.toHaveBeenCalled()
  })

  it('repairs duplicate, dangling and unlisted pages in one update, keeping all graphs', () => {
    const { doc, expected } = repairableFixture()
    const report = DocIntegrity.inspect(doc)

    expect(report.status).toBe('repairable')
    expect(report.issues.map(({ code }) => code)).toEqual([
      'invalid-page',
      'invalid-page',
      'duplicate-page',
      'unlisted-page',
    ])
    expect(DocIntegrity.planSafePageIds(doc)).toEqual(expected.meta.pageIds)

    const { yDoc } = createDocument(doc)
    const updated = vi.fn()
    yDoc.yDoc.on('update', updated)

    expect(yDoc.checkIntegrity().status).toBe('healthy')
    expect(yDoc.doc).toEqual(expected)
    expect(updated).toHaveBeenCalledTimes(1)
    expect(yDoc.saveBlocked).toBe(false)
  })

  it('rejects missing roots', () => {
    expect(DocIntegrity.inspect(undefined)).toMatchObject({
      status: 'corrupted',
      issues: [{ code: 'invalid-root' }],
    })
  })

  it.each<[string, (graphs: ReturnType<typeof fixture>) => void]>([
    ['no-pages', ({ doc }) => (doc.graphs = {})],
    ['id-mismatch', ({ rect }) => (rect.id = 'different')],
    ['invalid-belong', ({ rect }) => (rect.belong.index = '')],
    ['invalid-belong', ({ rect }) => (rect.belong.parentId = '')],
    ['missing-parent', ({ rect }) => (rect.belong.parentId = 'unknown')],
    ['invalid-parent', ({ frame, rect }) => (frame.belong.parentId = rect.id)],
    ['parent-cycle', ({ frame, group }) => (frame.belong.parentId = group.id)],
  ])('blocks %s even when the page list also needs repair', (code, corrupt) => {
    const graphs = fixture()
    corrupt(graphs)
    const { doc } = graphs
    doc.meta.pageIds.unshift('missing')

    const { yDoc } = createDocument(doc)
    const report = yDoc.checkIntegrity()

    expect(report.status).toBe('corrupted')
    expect(report.issues).toContainEqual(
      expect.objectContaining({ severity: 'fatal', code }),
    )
    expect(DocIntegrity.planSafePageIds(doc)).toBeUndefined()
    expect(yDoc.doc).toEqual(doc)
    expect(yDoc.readOnly).toBe(true)
    expect(yDoc.saveBlocked).toBe(true)
  })

  it('clears the integrity state on both create and open', async () => {
    const { doc } = fixture()
    doc.graphs = {}

    const { yDoc } = createDocument(doc)
    yDoc.checkIntegrity()

    yDoc.create(doc)
    expect(yDoc.integrityReport).toBeUndefined()
    expect(yDoc.readOnly).toBe(false)
    yDoc.checkIntegrity()

    await yDoc.open('new', { persist: false })
    expect(yDoc.integrityReport).toBeUndefined()
    expect(yDoc.saveBlocked).toBe(false)
  })
})

describe('DocMutator preflight', () => {
  it('rejects invalid batches before writing any graph or sibling', () => {
    const { doc, frame, group, rect, page } = fixture()
    const { yDoc, mutator } = createDocument(doc)
    const incoming = creator.rect({ belong: rect.belong })

    const before = Y.encodeStateAsUpdate(yDoc.yDoc)
    const reject = (write: () => void, error: RegExp) => {
      expect(write).toThrow(error)
      expect(yDoc.doc).toEqual(doc)
      expect(Y.encodeStateAsUpdate(yDoc.yDoc)).toEqual(before)
    }

    reject(() => mutator.insertNodes('missing', [incoming]), /Invalid parent/)
    reject(() => mutator.reparentNodes(rect.id, [frame]), /Invalid parent/)
    reject(() => mutator.insertNodes(page.id, [incoming], -1), /slot/)
    reject(() => mutator.reorderNodes(page.id, [frame.id], 1), /slot/)
    reject(() => mutator.reparentNodes(frame.id, [frame]), /cycle/)
    reject(() => mutator.reparentNodes(group.id, [frame]), /cycle/)
  })

  it('rejects structural and field writes after a fatal check', () => {
    const { doc, frame, rect } = fixture()
    frame.belong.parentId = frame.id
    const { yDoc, mutator } = createDocument(doc)
    yDoc.checkIntegrity()

    expect(() => mutator.deleteNodeIds([rect.id])).toThrow(/read-only/)
    expect(() => mutator.setNodeSize(rect, 12, 34)).toThrow(/read-only/)
    expect(() => mutator.insertNodes(frame.id, [creator.rect()])).toThrow(
      /read-only/,
    )
    expect(yDoc.doc).toEqual(doc)
  })
})

it('visits each graph and ancestor once despite a parent cycle', () => {
  const { doc, frame, group, rect } = fixture()
  frame.belong.parentId = group.id
  group.matrix.tx = 7
  frame.matrix.tx = 13

  const visited: string[] = []
  const traverse = createGraphTraverse({
    getDoc: () => doc,
    enter: ({ graph }) => {
      visited.push(graph.id)
    },
  })

  traverse([frame.id, group.id])
  expect(visited).toEqual([frame.id, group.id, rect.id])

  const { yDoc, index } = createDocument(doc)
  const helper = new DocHelper(new DocFinder(yDoc), index)
  expect(helper.findAncestor(frame.id).id).toBe(group.id)
  expect(helper.getAncestorMatrix(frame).tx).toBe(7)
  expect(helper.getRootMatrix(rect).tx).toBe(20)
})

const setupCloud = (doc: S.Doc) => {
  vi.stubGlobal('window', new EventTarget())
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})

  const file = {
    getContent: vi
      .fn<FileAPI['getContent']>()
      .mockResolvedValue({ content: YDocCodec.encode(doc), revision: 1 }),
    getRevision: vi.fn<FileAPI['getRevision']>().mockResolvedValue(1),
    saveContent: vi.fn<FileAPI['saveContent']>().mockResolvedValue(true),
  }

  const channel = {
    onBroadcast: vi.fn(),
    onPresenceLeave: vi.fn(),
    send: vi.fn(),
    subscribe: vi.fn(),
    track: vi.fn(),
    close: vi.fn(),
  }

  const canvas = {
    init: vi.fn(),
    onObservedViewChange: vi.fn(() => vi.fn()),
    applyObservedView: vi.fn(),
    cancelIfMissing: vi.fn(),
    clearMoveGuides: vi.fn(),
    switchToPage: vi.fn(),
    onCanvasInited: vi.fn(),
    clearSurface: vi.fn(),
    pageFirstRender: vi.fn(),
    requestFullRender: vi.fn(),
    requestRenderTopCanvas: vi.fn(),
    applyStructure: vi.fn(),
    applyChange: vi.fn(),
    pruneMissing: vi.fn(),
    onInteract: vi.fn(),
    setCursor: vi.fn(),
    saveThumbnail: vi.fn(),
  }

  const container = new ServiceContainer(
    {
      yDoc: YDoc,
      index: DocIndex,
      finder: DocFinder,
      select: Select,
      undo: Undo,
      sync: YSync,
      editorProjection: EditorProjection,
      session: Session,
    },
    {
      providers: [
        { provide: FileAPI, useValue: file },
        { provide: RealtimeAPI, useValue: { joinFileRoom: () => channel } },
        { provide: AuthAPI, useValue: { getUser: async () => null } },
        { provide: CanvasStub, useValue: canvas },
      ],
    },
  )
  cleanup.push(() => container.dispose())

  const yDoc = container.resolve('yDoc')
  const sync = container.resolve('sync')
  const session = container.resolve('session')
  const select = container.resolve('select')

  const open = yDoc.open
  vi.spyOn(yDoc, 'open').mockImplementation((id) => open(id, { persist: false }))
  return { yDoc, sync, session, select, canvas, file, error }
}

const expectBlocked = ({ yDoc, sync, file }: ReturnType<typeof setupCloud>) => {
  expect(file.saveContent).not.toHaveBeenCalled()
  expect(sync.status).toBe('error')
  expect(yDoc.integrityReport?.status).toBe('corrupted')
  expect(yDoc.readOnly).toBe(true)
  expect(yDoc.saveBlocked).toBe(true)
}

describe('YSync save gates', () => {
  it('marks a corrupted cloud document before Session finishes opening', async () => {
    const { doc, frame } = fixture()
    frame.belong.parentId = frame.id
    const cloud = setupCloud(doc)

    await cloud.yDoc.open('file')
    await cloud.sync.setup('file')
    expectBlocked(cloud)

    cloud.error.mockClear()
    cloud.yDoc.set(['graphs', frame.id, 'belong'], {
      ...frame.belong,
      parentId: doc.meta.pageIds[0],
    })
    expect(DocIntegrity.inspect(cloud.yDoc.doc).status).toBe('healthy')
    await cloud.sync.saveNow()
    expectBlocked(cloud)
    expect(cloud.error).toHaveBeenCalled()
  })

  it.each(['saveNow', 'timer', 'pagehide', 'close'])(
    'blocks fresh damage on %s',
    async (path) => {
      vi.useFakeTimers()
      const { doc, frame } = fixture()
      const cloud = setupCloud(doc)
      const { yDoc, sync } = cloud
      await cloud.session.openCloudFile('file')

      yDoc.set(['graphs', frame.id, 'belong'], {
        ...frame.belong,
        parentId: frame.id,
      })
      expect(sync.status).toBe('pending')

      if (path === 'saveNow') await sync.saveNow()
      if (path === 'timer') await vi.advanceTimersByTimeAsync(10_000)
      if (path === 'pagehide') window.dispatchEvent(new Event('pagehide'))
      if (path === 'close') sync.close()
      await vi.advanceTimersByTimeAsync(0)

      expectBlocked(cloud)
      expect(cloud.error).toHaveBeenCalled()
    },
  )

  it('repairs a cloud page list, marks it dirty and saves all nodes', async () => {
    const { doc, expected } = repairableFixture()
    const { yDoc, sync, file } = setupCloud(doc)

    await yDoc.open('file')
    await sync.setup('file')
    expect(yDoc.doc).toEqual(expected)
    expect(yDoc.integrityReport?.status).toBe('healthy')
    expect(sync.status).toBe('pending')

    await sync.saveNow()

    expect(file.saveContent).toHaveBeenCalledTimes(1)
    expect(sync.status).toBe('synced')

    const saved = new Y.Doc()
    cleanup.push(() => saved.destroy())
    Y.applyUpdate(saved, file.saveContent.mock.calls[0][1])
    expect(YDocCodec.open(saved).state).toEqual(expected)
  })
})

describe('Session', () => {
  it('initializes the viewport and switches it when the current page disappears', () => {
    const { doc, page } = fixture()
    const other = creator.page()
    creator.addPageToDoc(doc, other)
    const { session, yDoc, canvas } = setupCloud(doc)
    session.openLocalDoc('local', doc)
    session.onCanvasInited()
    expect(canvas.switchToPage).toHaveBeenCalledWith(page.id, { animate: false })
    expect(canvas.switchToPage).toHaveBeenCalledBefore(canvas.clearSurface)
    expect(canvas.pageFirstRender).toHaveBeenCalledTimes(1)

    yDoc.transact(() => yDoc.delete(['graphs', page.id]), 'remote')
    expect(canvas.cancelIfMissing).toHaveBeenCalledTimes(2)
    expect(canvas.clearMoveGuides).toHaveBeenCalledOnce()
    expect(canvas.switchToPage).toHaveBeenLastCalledWith(other.id, {
      animate: false,
    })
    expect(canvas.pageFirstRender).toHaveBeenCalledTimes(2)
    expect(canvas.clearSurface).toHaveBeenCalledTimes(2)
    expect(canvas.requestFullRender).toHaveBeenCalledTimes(2)
    expect(canvas.requestRenderTopCanvas).toHaveBeenCalledTimes(2)
  })

  it('repairs local files before selecting a page', () => {
    const { doc, expected } = repairableFixture()
    const { session, select, yDoc } = setupCloud(doc)

    expect(session.openLocalDoc('local', doc)).toEqual(expected)
    expect(select.selectPageId).toBe(expected.meta.pageIds[0])
    expect(yDoc.readOnly).toBe(false)
  })

  it('selects the first valid listed page but never saves a blocked file or its cover', async () => {
    const { doc, frame, page } = fixture()
    const other = creator.page()
    creator.addPageToDoc(doc, other)
    doc.meta.pageIds = ['missing', frame.id, other.id, page.id]
    frame.belong.parentId = frame.id
    const cloud = setupCloud(doc)
    const { session, select, sync, yDoc, canvas } = cloud
    const saveNow = vi.spyOn(sync, 'saveNow')

    await session.openCloudFile('file')
    expect(select.selectPageId).toBe(other.id)
    session.onCanvasInited()
    yDoc.set(['meta', 'name'], 'changed')
    await session.saveCurrentFile()
    window.dispatchEvent(new Event('pagehide'))

    expect(saveNow).not.toHaveBeenCalled()
    expect(canvas.saveThumbnail).not.toHaveBeenCalled()
    expectBlocked(cloud)
  })

  it('uses an unlisted valid page for viewing without modifying corrupted metadata', () => {
    const { doc, frame, page } = fixture()
    frame.belong.parentId = frame.id
    doc.meta.pageIds = ['missing']
    const { session, select, yDoc } = setupCloud(doc)

    session.openLocalDoc('local', doc)
    expect(select.selectPageId).toBe(page.id)
    expect(yDoc.doc).toEqual(doc)
    expect(yDoc.saveBlocked).toBe(true)
  })

  it('does not select a nonexistent page', () => {
    const { doc } = fixture()
    doc.graphs = {}
    const { session, select, yDoc } = setupCloud(doc)
    const selectPage = vi.spyOn(select, 'selectPage')

    session.openLocalDoc('local', doc)
    expect(selectPage).not.toHaveBeenCalled()
    expect(yDoc.saveBlocked).toBe(true)
  })

  it('still saves healthy content and its cover through the session', async () => {
    const { doc } = fixture()
    const { session, yDoc, file, canvas } = setupCloud(doc)

    await session.openCloudFile('file')
    session.onCanvasInited()
    yDoc.set(['meta', 'name'], 'updated')
    await session.saveCurrentFile()

    expect(file.saveContent).toHaveBeenCalledTimes(1)
    expect(canvas.saveThumbnail).toHaveBeenCalledWith('file')
  })
})
