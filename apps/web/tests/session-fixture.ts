import { ServiceContainer } from '@gitborlando/di-service'
import { AuthAPI } from 'src/global/api/auth'
import { CollabAPI, type CollabOptions } from 'src/global/api/collab'
import { FileAPI, type FileRole } from 'src/global/api/file'
import { FileAction } from 'src/global/file'
import { observable } from 'mobx'
import { StorageAPI } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'
import { Undo } from 'src/editor/action/undo'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { LayerNodeTree } from 'src/editor/projection/layer-tree'
import { EditorProjection } from 'src/editor/projection/sync'
import { Select } from 'src/editor/select'
import { Session } from 'src/editor/session'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { YDocCodec } from '@sigma/doc-core'
import { YSync } from 'src/editor/y-adapter/y-sync'
import { afterEach, vi } from 'vitest'
import * as Y from 'yjs'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))

export const snapshots = new Map<string, Uint8Array>()
const metadata = new Map<string, Map<string, string>>()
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

    async get(key: string) {
      return metadata.get(this.id)?.get(key)
    }

    async set(key: string, value: string) {
      const entries = metadata.get(this.id) ?? new Map<string, string>()
      entries.set(key, value)
      metadata.set(this.id, entries)
    }

    async clearData() {
      metadata.delete(this.id)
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
  metadata.clear()
  destroyed.mockClear()
  persistenceDestroyed.mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

export const setupCloud = (
  doc: S.Doc,
  role: FileRole = 'editor',
  userId = 'user',
) => {
  vi.stubGlobal('window', new EventTarget())
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const user = { id: userId }
  const auth = { getUser: vi.fn(async () => user), getCachedUser: () => user }
  const file = {
    getFile: vi.fn(async () => ({ role, docEpoch: 1 })),
    knownEpoch: () => 1,
  }
  const fileAction = {
    promoteDraftToCloud: vi.fn(async (_doc: S.Doc, id: string) => ({ id })),
  }
  const uploads = observable({ pending: 0, failed: false })
  const assets = { flushPending: vi.fn(async () => {}), uploadState: () => uploads }
  const destroy = vi.fn()
  const remoteOrigin = Symbol('provider')
  const sendStateless = vi.fn((payload: string) => {
    const { requestId } = JSON.parse(payload)
    queueMicrotask(() => persisted(1, requestId))
  })
  const connect = vi.fn((options: CollabOptions) => {
    queueMicrotask(() => {
      Y.applyUpdate(options.document, YDocCodec.encode(doc), remoteOrigin)
      options.onSynced()
    })
    return {
      awareness: null,
      sendStateless,
      destroy,
      isRemoteOrigin: (origin: unknown) => origin === remoteOrigin,
    }
  })
  const persisted = (seq: number, requestId?: string) => {
    connect.mock.calls
      .at(-1)![0]
      .onStateless(JSON.stringify({ type: 'persisted', requestId, seq }))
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
    saveThumbnail: vi.fn(async (_fileId: string, _seq: number) => {}),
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
        { provide: AssetStore, useValue: assets },
        { provide: StorageAPI, useValue: {} },
        { provide: FileAPI, useValue: file },
        { provide: FileAction, useValue: fileAction },
        { provide: CollabAPI, useValue: { connect } },
        { provide: AuthAPI, useValue: auth },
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
    fileAction,
    uploads,
    error,
    auth,
    assets,
    connect,
    sendStateless,
    persisted,
    remoteOrigin,
    destroy,
    dispose,
  }
}
