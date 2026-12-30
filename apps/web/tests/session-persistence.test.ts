import {
  destroyed,
  persistenceDestroyed,
  setupCloud,
  snapshots,
} from './session-fixture'
import { Disposer } from '@gitborlando/toolkit/disposer'
import { autorun } from 'mobx'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { Y_REALTIME_ORIGIN } from 'src/shared/constant'
import { assert, expect, it, vi } from 'vitest'

const creator = new DocCreator()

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
    window.dispatchEvent(new Event('pagehide'))
    dispose()
    if (mode === 'cloud') {
      expect(saveNow).toHaveBeenCalledOnce()
      expect(canvas.saveThumbnail).toHaveBeenCalledWith('file')
    } else {
      expect(saveNow).not.toHaveBeenCalled()
      expect(canvas.saveThumbnail).not.toHaveBeenCalled()
    }
  },
)

it('shows a load error without connecting to realtime on a cache miss', async () => {
  const { session, file, channel } = setupCloud(creator.doc())
  file.getContent.mockRejectedValue(new Error('offline'))
  expect(await session.openCloudFile('file')).toBeUndefined()
  expect(session.loadState).toBe('error')
  expect(session.loadError).toBe('file load failed')
  expect(channel.subscribe).not.toHaveBeenCalled()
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

it('keeps realtime edits pending until manual save when autosave is off', async () => {
  vi.useFakeTimers()
  const { session, sync, setting, yDoc, file } = setupCloud(creator.doc())
  await session.openCloudFile('file')
  setting.values.autosave = false
  yDoc.transact(() => yDoc.set(['meta', 'name'], 'remote'), Y_REALTIME_ORIGIN)
  expect(sync.status).toBe('pending')
  expect(session.saveState).toBe('cloud-pending')
  await vi.advanceTimersByTimeAsync(10_000)
  expect(file.getRevision).not.toHaveBeenCalled()
  expect(file.saveContent).not.toHaveBeenCalled()
  await sync.saveNow()
  expect(file.saveContent).toHaveBeenCalledOnce()
  expect(session.saveState).toBe('cloud-synced')
  yDoc.set(['meta', 'name'], 'last edit')
  window.dispatchEvent(new Event('pagehide'))
  expect(file.saveContent).toHaveBeenCalledTimes(2)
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
