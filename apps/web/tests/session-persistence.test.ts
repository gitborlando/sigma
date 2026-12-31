import {
  destroyed,
  persistenceDestroyed,
  setupCloud,
  snapshots,
} from './session-fixture'
import { Disposer } from '@gitborlando/toolkit/disposer'
import { autorun } from 'mobx'
import { DocCreator } from 'src/editor/doc/creator'
import { YDocCodec } from '@sigma/doc-core'
import { DocIndex } from 'src/editor/doc/doc-index'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { ApiError, NetworkError } from 'src/global/api/client'
import { assert, expect, it, vi } from 'vitest'

const creator = new DocCreator()

it('opens a new epoch without replaying corrupted old state', async () => {
  const damaged = creator.doc()
  damaged.graphs = {}
  snapshots.set('cloud:user:file:v1', YDocCodec.encode(damaged))
  const cloud = setupCloud(creator.doc())
  cloud.file.getFile.mockResolvedValue({ role: 'editor', docEpoch: 2 })

  await cloud.session.openCloudFile('file')
  expect(snapshots.has('cloud:user:file:v2')).toBe(true)
  expect(cloud.connect.mock.calls[0][0].readOnly).toBe(false)
  expect(cloud.yDoc.readOnly).toBe(false)
})

it('clears corrupted local state and connects a clean writable document', async () => {
  const damaged = creator.doc()
  damaged.graphs = {}
  snapshots.set('cloud:user:file:v1', YDocCodec.encode(damaged))
  const cloud = setupCloud(creator.doc())
  await cloud.session.openCloudFile('file')
  expect(cloud.yDoc.readOnlyReason).toBe('corrupted')
  const original = cloud.yDoc.yDoc
  const clear = vi.spyOn(cloud.yDoc.persistence!, 'clearData')

  await cloud.session.reloadCloudFromServer()
  expect(clear).toHaveBeenCalledOnce()
  expect(cloud.yDoc.yDoc).not.toBe(original)
  expect(cloud.session.saveState).toBe('cloud-synced')
  expect(cloud.connect.mock.calls[1][0].readOnly).toBe(false)
})

it('retains the target on promotion failure and stays in a concurrently edited draft', async () => {
  const { session, fileAction, yDoc } = setupCloud(creator.doc())
  await session.openLocalDraft('draft', () => creator.doc())
  fileAction.promoteDraftToCloud.mockRejectedValueOnce(new Error('partial upload'))
  await expect(session.promoteDraftToCloud()).rejects.toThrow('partial upload')
  const id = fileAction.promoteDraftToCloud.mock.calls[0][1]

  const saving = session.promoteDraftToCloud()
  yDoc.set(['meta', 'name'], 'new edit')
  expect(await saving).toEqual({ id, changed: true })
  expect(await session.promoteDraftToCloud()).toEqual({ id, changed: true })
  expect(session.mode).toBe('draft')
  expect(yDoc.doc.meta.name).toBe('new edit')
})

it('reports image failures and waits for a successful retry', async () => {
  const { session, sync, uploads, assets } = setupCloud(creator.doc())
  await session.openCloudFile('file')
  uploads.pending = 1
  expect(session.saveState).toBe('cloud-pending')
  uploads.failed = true
  assets.flushPending.mockRejectedValueOnce(new Error('upload failed'))
  expect(await sync.saveNow()).toBe('error')
  expect(session.saveState).toBe('cloud-error')

  uploads.failed = false
  uploads.pending = 0
  expect(await sync.saveNow()).toBe('synced')
  expect(session.saveState).toBe('cloud-synced')
})

it('rebuilds viewer connections on ordinary reconnect after a role change', async () => {
  const cloud = setupCloud(creator.doc(), 'viewer')
  await cloud.session.openCloudFile('file')
  const connection = cloud.connect.mock.calls[0][0]
  connection.onClose(1006)
  cloud.file.getFile.mockResolvedValue({ role: 'editor', docEpoch: 1 })
  connection.onSynced()

  await vi.waitFor(() => expect(cloud.connect).toHaveBeenCalledTimes(2))
  expect(cloud.destroy).toHaveBeenCalledOnce()
  expect(cloud.connect.mock.calls[1][0].readOnly).toBe(false)
  expect(cloud.session.canUploadAssets).toBe(true)
})

it('returns offline on disconnect and error on timeout or failed sends', async () => {
  const cloud = setupCloud(creator.doc())
  await cloud.session.openCloudFile('file')
  vi.useFakeTimers()
  cloud.sendStateless.mockImplementation(() => {})
  const timed = cloud.sync.saveNow()
  await vi.advanceTimersByTimeAsync(15000)
  expect(await timed).toBe('error')
  cloud.sendStateless.mockImplementationOnce(() => {
    throw new Error('send failed')
  })
  expect(await cloud.sync.saveNow()).toBe('error')

  const saving = cloud.sync.saveNow()
  cloud.connect.mock.calls[0][0].onClose(1006)
  expect(await saving).toBe('offline')
  expect(await cloud.sync.saveNow()).toBe('offline')
})

it('waits for edits made after Ctrl+S before resolving', async () => {
  const { session, sync, yDoc, sendStateless, persisted } = setupCloud(creator.doc())
  await session.openCloudFile('file')
  sendStateless.mockClear().mockImplementation(() => {})
  const receipt = (index: number) =>
    persisted(index + 2, JSON.parse(sendStateless.mock.calls[index][0]).requestId)
  const done = vi.fn()
  const saving = sync.saveNow().then(done)
  yDoc.set(['meta', 'name'], 'latest')
  receipt(0)
  await vi.waitFor(() => expect(sendStateless).toHaveBeenCalledTimes(2))
  expect(done).not.toHaveBeenCalled()
  receipt(1)
  await saving
  expect(done).toHaveBeenCalledWith('synced')
})

it('saves the current page on demand and a dirty cover only once on exit', async () => {
  const doc = creator.doc()
  const other = creator.page()
  creator.addPageToDoc(doc, other)
  const { session, select, canvas, yDoc, persisted, dispose } = setupCloud(doc)
  await session.openCloudFile('file')
  session.onCanvasInited()
  yDoc.set(['meta', 'name'], 'edited')
  persisted(1)
  await Promise.resolve()
  expect(canvas.saveThumbnail).not.toHaveBeenCalled()

  await session.saveCurrentFile()
  select.selectPage(other.id)
  await session.saveCurrentFile()
  expect(canvas.saveThumbnail).toHaveBeenCalledTimes(2)
  yDoc.set(['meta', 'name'], 'more edits')
  window.dispatchEvent(new Event('pagehide'))
  dispose()
  expect(canvas.saveThumbnail).toHaveBeenCalledTimes(3)
})

it.each([
  ['ephemeral', 'ephemeral'],
  ['draft', 'local-saved'],
  ['cloud', 'cloud-synced'],
] as const)(
  'only allows uploads and cloud saves in cloud mode: %s',
  async (mode, state) => {
    const doc = creator.doc()
    const { session, sync, yDoc, canvas, dispose } = setupCloud(doc)
    const saveNow = vi.spyOn(sync, 'saveNow')
    if (mode === 'ephemeral') session.openEphemeralDoc('demo:sample', doc)
    if (mode === 'draft') await session.openLocalDraft('template:sample', () => doc)
    if (mode === 'cloud') await session.openCloudFile('file')
    expect(session.saveState).toBe(state)
    expect(session.canUploadAssets).toBe(mode === 'cloud')
    expect(!!yDoc.persistence).toBe(mode !== 'ephemeral')

    session.onCanvasInited()
    yDoc.set(['meta', 'name'], 'edited')
    await session.saveCurrentFile()
    dispose()
    if (mode === 'cloud') {
      expect(saveNow).toHaveBeenCalledOnce()
      expect(canvas.saveThumbnail).toHaveBeenCalledWith('file', 1)
    } else {
      expect(saveNow).not.toHaveBeenCalled()
      expect(canvas.saveThumbnail).not.toHaveBeenCalled()
    }
  },
)

it('shows a load error without connecting to realtime on a cache miss', async () => {
  const { session, file, connect } = setupCloud(creator.doc())
  file.getFile.mockRejectedValue(new NetworkError(new TypeError()))
  expect(await session.openCloudFile('file')).toBeUndefined()
  expect(session.loadState).toBe('error')
  expect(session.loadError).toBe('file load failed')
  expect(connect).not.toHaveBeenCalled()
})

it.each([
  [401, 'file login required'],
  [403, 'file access denied'],
  [404, 'file not found'],
  [410, 'file deleted'],
] as const)('never falls back to cache after HTTP %i', async (status, message) => {
  const doc = creator.doc()
  const first = setupCloud(doc)
  await first.session.openCloudFile('file')
  first.dispose()
  expect(snapshots.has('cloud:user:file:v1')).toBe(true)

  const { session, file, connect } = setupCloud(doc)
  file.getFile.mockRejectedValue(new ApiError(status, 'HTTP_ERROR', 'denied'))
  expect(await session.openCloudFile('file')).toBeUndefined()
  expect(session.loadState).toBe('error')
  expect(session.loadError).toBe(message)
  expect(connect).not.toHaveBeenCalled()
})

it('isolates offline cloud documents by user and file', async () => {
  const doc = creator.doc()
  const first = setupCloud(doc, 'editor', 'alice')
  await first.session.openCloudFile('file')
  first.dispose()
  expect(snapshots.has('cloud:alice:file:v1')).toBe(true)

  for (const [userId, fileId] of [
    ['bob', 'file'],
    ['alice', 'other'],
  ]) {
    const { session, file, connect, dispose } = setupCloud(doc, 'editor', userId)
    file.getFile.mockRejectedValue(new NetworkError(new TypeError()))
    expect(await session.openCloudFile(fileId)).toBeUndefined()
    expect(session.loadState).toBe('error')
    expect(connect).not.toHaveBeenCalled()
    dispose()
  }
})

it('keeps viewers read-only online and offline without flushing', async () => {
  const doc = creator.doc()
  const viewer = setupCloud(doc, 'viewer')
  await viewer.session.openCloudFile('file')
  expect(viewer.connect.mock.calls[0][0].readOnly).toBe(true)
  expect(viewer.yDoc.readOnlyReason).toBe('permission')
  expect(viewer.session.saveState).toBe('read-only')
  expect(viewer.session.canUploadAssets).toBe(false)
  viewer.session.onCanvasInited()
  await viewer.session.saveCurrentFile()
  await viewer.sync.saveNow()
  viewer.dispose()
  expect(viewer.sendStateless).not.toHaveBeenCalled()
  expect(viewer.canvas.saveThumbnail).not.toHaveBeenCalled()

  const offline = setupCloud(doc)
  offline.file.getFile.mockRejectedValue(new NetworkError(new TypeError()))
  expect(await offline.session.openCloudFile('file')).toEqual(doc)
  expect(offline.yDoc.readOnlyReason).toBe('permission')
  expect(offline.session.saveState).toBe('read-only')
  expect(offline.connect).not.toHaveBeenCalled()
})

it('reports a failed draft open atomically', async ({ onTestFinished }) => {
  const { session, yDoc } = setupCloud(creator.doc())
  vi.spyOn(yDoc, 'open').mockRejectedValue(new Error('storage unavailable'))
  const states: string[] = []
  onTestFinished(
    autorun(() => {
      states.push(`${session.mode}:${session.loadState}:${session.loadError}`)
    }),
  )
  await session.openLocalDraft('template:poster', creator.doc)
  expect(states).toEqual([
    'ephemeral:idle:',
    'draft:loading:',
    'draft:error:file load failed',
  ])
})

it('restores a draft and resets persistent content, canvas and editing state', async ({
  onTestFinished,
}) => {
  const seed = () => {
    const doc = creator.doc()
    const page = doc.graphs[doc.meta.pageIds[0]]
    assert(page.type === 'page')
    const frame = creator.frame({ id: 'frame' })
    creator.addChild(doc, page, frame)
    creator.addChild(doc, frame, creator.text({ id: 'title' }))
    return doc
  }
  const first = setupCloud(seed())
  const id = 'template:poster'
  const original = await first.session.openLocalDraft(id, seed)
  expect(original?.meta.pageIds).toHaveLength(1)
  first.yDoc.set(['meta', 'name'], 'my draft')
  expect(snapshots.has(`draft:${id}`)).toBe(true)
  first.dispose()

  const { session, yDoc, canvas, layers, text } = setupCloud(seed())
  await session.openLocalDraft(id, seed)
  const names: string[] = []
  onTestFinished(
    autorun(() => {
      names.push(yDoc.observedMeta('name'))
    }),
  )
  const clear = vi.spyOn(yDoc.persistence!, 'clearData')
  session.onCanvasInited()
  text.start('title')
  text.updateDraft('unsaved')
  layers.toggleNodeExpanded('frame', true)
  expect(text.editingNodeId).toBe('title')
  expect(layers.hasNodeExpanded).toBe(true)

  await session.resetDraft()
  expect(clear).toHaveBeenCalledOnce()
  expect(names).toEqual(['my draft', seed().meta.name])
  expect(session.loadState).toBe('ready')
  expect(text.editingNodeId).toBe('')
  expect(text.draftContent).toBe('')
  expect(layers.getNodeExpanded('frame')).toBeUndefined()
  expect(canvas.setInteraction).toHaveBeenCalledWith('select')
  expect(canvas.cancelIfMissing.mock.calls[0][0]('title')).toBe(false)
  expect(canvas.pruneMissing.mock.calls[0][0]('title')).toBe(false)
  expect(canvas.clearMoveGuides).toHaveBeenCalledOnce()
  expect(canvas.zoomToFitAll).toHaveBeenCalledTimes(2)
  expect(canvas.pageFirstRender).toHaveBeenCalledTimes(2)
  expect(canvas.switchToPage).toHaveBeenLastCalledWith(yDoc.doc.meta.pageIds[0], {
    animate: false,
  })
  yDoc.set(['meta', 'name'], 'after reset')
  expect(canvas.applyChange).toHaveBeenCalledOnce()
})

it('keeps remote changes and cache replay synced without flushing or capturing a cover', async () => {
  const { session, yDoc, remoteOrigin, persisted, sendStateless, canvas } =
    setupCloud(creator.doc())
  await session.openCloudFile('file')
  session.onCanvasInited()
  sendStateless.mockClear()

  yDoc.transact(() => yDoc.set(['meta', 'name'], 'peer edit'), remoteOrigin)
  expect(session.saveState).toBe('cloud-synced')
  yDoc.transact(() => yDoc.set(['meta', 'name'], 'cache replay'), yDoc.persistence)
  expect(session.saveState).toBe('cloud-synced')
  persisted(2)
  await Promise.resolve()
  expect(sendStateless).not.toHaveBeenCalled()
  expect(canvas.saveThumbnail).not.toHaveBeenCalled()
})

it('requires a matching persisted receipt covering the latest edit', async () => {
  const { session, yDoc, sendStateless, persisted } = setupCloud(creator.doc())
  await session.openCloudFile('file')
  expect(session.saveState).toBe('cloud-synced')
  sendStateless.mockClear().mockImplementation(() => {})

  yDoc.set(['meta', 'name'], 'edited')
  expect(session.saveState).toBe('cloud-pending')
  persisted(2)
  const first = JSON.parse(sendStateless.mock.calls[0][0])
  expect(first).toMatchObject({ type: 'flush', requestId: expect.any(String) })
  persisted(2, 'unrelated')
  expect(session.saveState).toBe('cloud-pending')
  yDoc.set(['meta', 'name'], 'newer edit')
  persisted(2, first.requestId)
  expect(session.saveState).toBe('cloud-pending')

  persisted(3)
  const latest = JSON.parse(sendStateless.mock.calls.at(-1)![0])
  expect(latest.requestId).not.toBe(first.requestId)
  persisted(3, latest.requestId)
  expect(session.saveState).toBe('cloud-synced')
})

it('waits for the Ctrl+S flush receipt and saves one cover per sequence', async () => {
  const { session, yDoc, canvas, sendStateless, persisted } = setupCloud(
    creator.doc(),
  )
  await session.openCloudFile('file')
  session.onCanvasInited()
  yDoc.set(['meta', 'name'], 'edited')
  canvas.saveThumbnail.mockClear()
  sendStateless.mockClear().mockImplementation(() => {})
  const finished = vi.fn()
  const saving = session.saveCurrentFile().then(finished)
  await vi.waitFor(() => expect(sendStateless).toHaveBeenCalledOnce())
  const flush = JSON.parse(sendStateless.mock.calls[0][0])
  expect(flush).toMatchObject({ type: 'flush', requestId: expect.any(String) })
  expect(finished).not.toHaveBeenCalled()
  expect(canvas.saveThumbnail).not.toHaveBeenCalled()

  persisted(2, flush.requestId)
  await saving
  const repeated = session.saveCurrentFile()
  await vi.waitFor(() => expect(sendStateless).toHaveBeenCalledTimes(2))
  const next = JSON.parse(sendStateless.mock.calls[1][0])
  persisted(2, next.requestId)
  await repeated
  expect(canvas.saveThumbnail).toHaveBeenCalledWith('file', 2)
  expect(canvas.saveThumbnail).toHaveBeenCalledOnce()
})

it('flushes images on reconnect and stops after deletion', async () => {
  const cloud = setupCloud(creator.doc())
  await cloud.session.openCloudFile('file')
  const connection = cloud.connect.mock.calls[0][0]
  connection.onClose(1006)
  expect(cloud.sync.status).toBe('error')
  connection.onSynced()
  await vi.waitFor(() => expect(cloud.assets.flushPending).toHaveBeenCalledTimes(2))
  connection.onClose(4404)
  expect(cloud.yDoc.readOnlyReason).toBe('deleted')
  expect(cloud.destroy).toHaveBeenCalledOnce()
  connection.onSynced()
  expect(cloud.assets.flushPending).toHaveBeenCalledTimes(2)
})

it('rechecks the account and role when sharing changes', async () => {
  const cloud = setupCloud(creator.doc())
  await cloud.session.openCloudFile('file')
  cloud.file.getFile.mockResolvedValue({ role: 'viewer', docEpoch: 1 })
  cloud.connect.mock.calls[0][0].onClose(4403)
  expect(cloud.session.canUploadAssets).toBe(false)
  await vi.waitFor(() => expect(cloud.connect).toHaveBeenCalledTimes(2))
  expect(cloud.auth.getUser).toHaveBeenCalledTimes(2)
  expect(cloud.yDoc.readOnlyReason).toBe('permission')
  expect(cloud.connect.mock.calls[1][0].readOnly).toBe(true)
})

it('reports persistence failures without saving a cover', async () => {
  const cloud = setupCloud(creator.doc())
  await cloud.session.openCloudFile('file')
  cloud.session.onCanvasInited()
  cloud.sendStateless.mockImplementation((payload) => {
    const { requestId } = JSON.parse(payload)
    cloud.connect.mock.calls[0][0].onStateless(
      JSON.stringify({ type: 'persist-error', code: 'PERSIST_FAILED', requestId }),
    )
  })
  await cloud.session.saveCurrentFile()
  expect(cloud.sync.status).toBe('error')
  expect(cloud.canvas.saveThumbnail).not.toHaveBeenCalled()
})

it('destroys an opening Y.Doc when its owner is disposed during sync', async () => {
  const index = new DocIndex()
  const yDoc = new YDoc(index)
  const opening = yDoc.open('draft:pending')
  yDoc.dispose()
  await opening
  expect(persistenceDestroyed).toHaveBeenCalledOnce()
  expect(destroyed).toHaveBeenCalledOnce()
  expect(yDoc.yDoc).toBeUndefined()
  index.dispose()
})

it('notifies read-only observers when integrity changes', ({ onTestFinished }) => {
  const creator = new DocCreator()
  const index = new DocIndex()
  const yDoc = new YDoc(index)
  const doc = creator.doc()
  doc.graphs = {}
  yDoc.create(doc)
  const blocked: boolean[] = []
  const stop = autorun(() => {
    blocked.push(yDoc.readOnly && yDoc.saveBlocked)
  })
  onTestFinished(() => {
    stop()
    yDoc.dispose()
    index.dispose()
    creator.dispose()
  })
  yDoc.checkIntegrity()
  yDoc.create(creator.doc())
  expect(blocked).toEqual([false, true, false])
})

it('runs every disposer and defers registrations made during cleanup', () => {
  const scope = new Disposer()
  const next = vi.fn()
  const last = vi.fn()
  const failure = new Error('cleanup failed')
  scope.register(() => {
    scope.register(next)
    throw failure
  }, last)

  expect(scope.dispose).toThrow(AggregateError)
  expect(last).toHaveBeenCalledOnce()
  expect(next).not.toHaveBeenCalled()
  scope.dispose()
  expect(next).toHaveBeenCalledOnce()
  expect(last).toHaveBeenCalledOnce()
})
