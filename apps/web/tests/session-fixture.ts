import { ServiceContainer } from '@gitborlando/di-service'
import { AuthAPI, FileAPI, RealtimeAPI } from '@sigma/api'
import { Undo } from 'src/editor/action/undo'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { LayerNodeTree } from 'src/editor/projection/layer-tree'
import { EditorProjection } from 'src/editor/projection/sync'
import { Select } from 'src/editor/select'
import { Session } from 'src/editor/session'
import { Setting } from 'src/editor/setting'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { YDocCodec } from 'src/editor/y-adapter/y-doc-codec'
import { YSync } from 'src/editor/y-adapter/y-sync'
import { afterEach, vi } from 'vitest'
import * as Y from 'yjs'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))

export const snapshots = new Map<string, Uint8Array>()
export const destroyed = vi.fn()
export const persistenceDestroyed = vi.fn()
vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: class {
    readonly whenSynced = Promise.resolve()
    destroy = persistenceDestroyed

    constructor(
      private readonly id: string,
      doc: Y.Doc,
    ) {
      const saved = snapshots.get(id)
      if (saved) Y.applyUpdate(doc, saved)
      doc.on('update', () => snapshots.set(id, Y.encodeStateAsUpdate(doc)))
      doc.on('destroy', destroyed)
    }

    async clearData() {
      snapshots.delete(this.id)
    }
  },
}))

// Exercise Session, projection, text editing and layer state without a canvas.
const { CanvasStub } = vi.hoisted(() => ({ CanvasStub: class {} }))
vi.mock('src/editor/io/exporter', () => ({ DocExporter: CanvasStub }))
vi.mock('src/editor/action/viewport', () => ({ ViewportAction: CanvasStub }))
vi.mock('src/editor/render/surface', () => ({ RenderSurface: CanvasStub }))
vi.mock('src/editor/render/pipeline', () => ({ RenderPipeline: CanvasStub }))
vi.mock('src/editor/render/top-overlay', () => ({ TopOverlay: CanvasStub }))
vi.mock('src/editor/render/tree', () => ({ RenderTree: CanvasStub }))
vi.mock('src/editor/stage/interact/interact', () => ({ StageInteract: CanvasStub }))
vi.mock('src/editor/stage/interact/move', () => ({ StageMove: CanvasStub }))
vi.mock('src/editor/stage/interact/pen', () => ({ StagePen: CanvasStub }))
vi.mock('src/editor/stage/viewport', () => ({ StageViewport: CanvasStub }))
vi.mock('src/editor/stage/cursor', () => ({ StageCursor: CanvasStub }))
vi.mock('src/editor/stage/event', () => ({ StageEvent: CanvasStub }))
vi.mock('src/editor/stage/guide-state', () => ({ StageGuides: CanvasStub }))
vi.mock('src/editor/stage/transformer', () => ({ StageTransformer: CanvasStub }))
vi.mock('src/editor/y-adapter/y-aware', () => ({ YAware: CanvasStub }))

const cleanup = new Set<() => void>()
afterEach(() => {
  for (const dispose of cleanup) dispose()
  snapshots.clear()
  destroyed.mockClear()
  persistenceDestroyed.mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

export const setupCloud = (doc: S.Doc) => {
  vi.stubGlobal('window', new EventTarget())
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const setting = { values: { autosave: true } }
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
    applyChange: vi.fn(),
    pruneMissing: vi.fn(),
    onInteract: vi.fn(),
    setCursor: vi.fn(),
    setInteraction: vi.fn(),
    saveThumbnail: vi.fn(),
    zoomToFitAll: vi.fn(),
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
      layers: LayerNodeTree,
      text: StageTextEditor,
      session: Session,
    },
    {
      providers: [
        { provide: Setting, useValue: setting },
        { provide: FileAPI, useValue: file },
        { provide: RealtimeAPI, useValue: { joinFileRoom: () => channel } },
        { provide: AuthAPI, useValue: { getUser: async () => null } },
        { provide: CanvasStub, useValue: canvas },
      ],
    },
  )
  const dispose = () => {
    cleanup.delete(dispose)
    container.dispose()
  }
  cleanup.add(dispose)

  return {
    yDoc: container.resolve('yDoc'),
    sync: container.resolve('sync'),
    session: container.resolve('session'),
    select: container.resolve('select'),
    layers: container.resolve('layers'),
    text: container.resolve('text'),
    canvas,
    file,
    error,
    setting,
    channel,
    dispose,
  }
}
