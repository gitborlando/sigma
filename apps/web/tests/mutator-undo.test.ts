import { getServicesProxy, ServiceContainer } from '@gitborlando/di-service'
import type { RealtimeChannel } from '@sigma/api'
import { PageAction } from 'src/editor/action/page'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { DocMutator } from 'src/editor/doc/mutator'
import { EditorProjection } from 'src/editor/projection/sync'
import { Select } from 'src/editor/select'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StagePen } from 'src/editor/stage/interact/pen'
import { NodeAction } from 'src/editor/action/node'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { encodeBase64, YRealtime } from 'src/editor/y-adapter/y-realtime'
import { assert, describe, expect, it, onTestFinished, vi } from 'vitest'
import * as Y from 'yjs'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))
vi.mock('src/editor/projection/sync', () => ({ EditorProjection: class {} }))
vi.mock('src/editor/stage/guide-state', () => ({ StageGuides: class {} }))
vi.mock('src/editor/stage/interact/pen', () => ({ StagePen: class {} }))
vi.mock('src/editor/action/node', () => ({ NodeAction: class {} }))
vi.mock('src/editor/stage/viewport', () => ({ StageViewport: class {} }))

const setup = () => {
  const container = new ServiceContainer({
    creator: DocCreator,
    index: DocIndex,
    yDoc: YDoc,
    finder: DocFinder,
    mutator: DocMutator,
    select: Select,
    undo: Undo,
    pageAction: PageAction,
    projection: EditorProjection,
    guides: StageGuides,
    pen: StagePen,
    nodeAction: NodeAction,
    viewport: StageViewport,
  })
  onTestFinished(() => container.dispose())
  const editor = getServicesProxy(container)
  const { creator, yDoc, select, undo } = editor
  const doc = creator.doc()
  const page = doc.graphs[doc.meta.pageIds[0]]
  assert(page.type === 'page')
  const frame = creator.frame()
  const point = creator.point({ x: 2, y: 3, out: { x: 4, y: 5 } })
  const path = creator.path({ width: 10, height: 20, points: [point] })
  creator.addChild(doc, page, frame)
  creator.addChild(doc, frame, path)
  yDoc.create(doc)
  select.selectPage(page.id)
  undo.setup()
  const updates = vi.fn()
  yDoc.yDoc.on('update', updates)
  return { editor, page, frame, path, updates }
}

describe('DocMutator', () => {
  it('batches writes and ignores matching metadata, fields and geometry', () => {
    const { editor, page, path, updates } = setup()
    const { mutator, yDoc } = editor
    const update = () => {
      mutator.setDocName('Draft')
      mutator.setPageBackground(page.id, '#ABCDEF')
      mutator.setNodeFields<S.Path>(path.id, { name: 'Curve', fillRule: 'evenodd' })
    }
    mutator.batch(update)
    expect(yDoc.doc.meta.name).toBe('Draft')
    expect(yDoc.doc.graphs[page.id]).toMatchObject({ background: '#ABCDEF' })
    expect(yDoc.doc.graphs[path.id]).toMatchObject({
      name: 'Curve',
      fillRule: 'evenodd',
    })
    update()
    mutator.setNodeSize(path, path.width, path.height)
    mutator.setMatrix(path, { ...path.matrix })
    mutator.setNodeGeometry(path, { points: structuredClone(path.points) })
    mutator.setNodeFields(path.id, { fills: structuredClone(path.fills) })
    expect(updates).toHaveBeenCalledOnce()

    mutator.setNodeFields<S.Path>(path.id, { fillRule: undefined })
    mutator.setNodeFields<S.Path>(path.id, { fillRule: undefined })
    expect(yDoc.doc.graphs[path.id]).not.toHaveProperty('fillRule')
    expect(updates).toHaveBeenCalledTimes(2)
  })

  it('validates page IDs and removes only the requested subtree in one update', () => {
    const { editor, page, frame, path, updates } = setup()
    const { creator, mutator, yDoc, index } = editor
    const other = creator.page()
    expect(() => mutator.removePage(page.id)).toThrow(/last page/)
    for (const id of ['', 'constructor', page.id, path.id])
      expect(() => mutator.addPage({ ...other, id })).toThrow()
    expect(() => mutator.setPageBackground(frame.id, '#FFFFFF')).toThrow()
    expect(updates).not.toHaveBeenCalled()

    mutator.addPage(other)
    expect(yDoc.doc.meta.pageIds).toEqual([page.id, other.id])
    expect(() => mutator.removePage('missing')).toThrow()
    expect(updates).toHaveBeenCalledOnce()
    mutator.removePage(page.id)
    expect(updates).toHaveBeenCalledTimes(2)
    expect(yDoc.doc.meta.pageIds).toEqual([other.id])
    expect(yDoc.doc.graphs).toEqual({ [other.id]: other })
    expect(index.childIds(frame.id)).toEqual([])
    expect(index.parentOf(path.id)).toBeUndefined()
  })

  it('rejects structural fields before applying any changes', () => {
    const { editor, page, path, updates } = setup()
    for (const key of ['id', 'type', 'variant', 'belong'] as const) {
      const fields = { name: 'not written', [key]: path[key] }
      expect(() => editor.mutator.setNodeFields(path.id, fields)).toThrow(key)
    }
    expect(() => editor.mutator.setNodeFields(page.id, { name: 'bad' })).toThrow()
    expect(updates).not.toHaveBeenCalled()
  })

  it('scales handles unless explicit points are supplied and uses live dimensions', () => {
    const { editor, path, updates } = setup()
    const { mutator, yDoc, creator } = editor
    const matrix = { ...path.matrix, tx: 30 }
    mutator.setNodeGeometry(path, { width: 20, height: 60, matrix })
    expect(yDoc.doc.graphs[path.id]).toMatchObject({
      matrix,
      points: [{ x: 4, y: 9, out: { x: 8, y: 15 } }],
    })
    expect(updates).toHaveBeenCalledOnce()

    const points = [creator.point({ x: 7, y: 8 })]
    mutator.setNodeGeometry(path, { width: 10, points })
    mutator.setNodeGeometry(path, { matrix: path.matrix })
    mutator.setNodeGeometry(path, { matrix: { ...path.matrix } })
    expect(yDoc.doc.graphs[path.id]).toMatchObject({
      width: 10,
      height: 60,
      matrix: path.matrix,
      points,
    })
    expect(updates).toHaveBeenCalledTimes(3)
  })

  it('validates the entire move before writing matrices and parent links together', () => {
    const { editor, page, frame, path, updates } = setup()
    const { mutator, creator, yDoc, index } = editor
    const matrix = { ...path.matrix, ty: 42 }
    const matrices = new Map([
      [path.id, matrix],
      [frame.id, matrix],
    ])
    const move = (parent: ID, nodes: S.Node[], slot = 0) =>
      mutator.reparentNodes(parent, nodes, slot, matrices)
    expect(() => move(path.id, [frame])).toThrow(/parent/)
    expect(() => move(page.id, [path, creator.rect()])).toThrow(/node/)
    expect(() => move(page.id, [path, path])).toThrow(/Duplicate/)
    expect(() => move(frame.id, [path, frame])).toThrow(/cycle/)
    expect(() => move(page.id, [path], 2)).toThrow(/slot/)
    expect(updates).not.toHaveBeenCalled()
    expect(yDoc.doc.graphs[path.id]).toEqual(path)

    move(page.id, [path])
    expect(index.childIds(page.id)).toEqual([path.id, frame.id])
    expect(yDoc.doc.graphs[path.id]).toMatchObject({ matrix })
    expect(yDoc.doc.graphs[frame.id]).toEqual(frame)
    move(page.id, [path])
    expect(updates).toHaveBeenCalledOnce()
  })

  it('blocks every write entry, even empty or same-value operations, when read-only', () => {
    const { editor, page, frame, path, updates } = setup()
    const { yDoc, mutator } = editor
    yDoc.integrityReport = { status: 'corrupted', issues: [] }
    const callback = vi.fn()
    const writes = [
      () => mutator.batch(callback),
      () => mutator.setDocName(yDoc.doc.meta.name),
      () => mutator.setPageBackground(page.id, '#000000'),
      () => mutator.addPage(page),
      () => mutator.removePage(page.id),
      () => mutator.setNodeFields(path.id, {}),
      () => mutator.setNodeGeometry(path, {}),
      () => mutator.setMatrix(path, path.matrix),
      () => mutator.setNodeSize(path, path.width, path.height),
      () => mutator.addNodes([]),
      () => mutator.insertNodes(frame.id, []),
      () => mutator.reparentNodes(page.id, [path]),
      () => mutator.reorderNodes(frame.id, [path.id], 0),
      () => mutator.deleteNodeIds([path.id]),
      () => mutator.cloneNodes([path.id]),
    ]
    for (const write of writes) expect(write).toThrow(/read-only/)
    expect(callback).not.toHaveBeenCalled()
    expect(updates).not.toHaveBeenCalled()
  })
})

describe('explicit undo boundaries', () => {
  it('uses the live selection and separates adjacent document steps', () => {
    const { editor, frame, path } = setup()
    const { select, undo, mutator, finder } = editor
    select.select(frame.id)
    const result = undo.runStep('rename', () => {
      mutator.setNodeFields(path.id, { name: 'first' })
      select.replaceSelection({ [path.id]: true })
      return 42
    })
    expect(result).toBe(42)
    undo.runStep('again', () => mutator.setNodeFields(path.id, { name: 'second' }))
    expect(undo.stack).toHaveLength(2)
    undo.undo()
    expect(finder.findNode(path.id).name).toBe('first')
    expect(select.selectIds).toEqual([path.id])
    undo.undo()
    expect(finder.findNode(path.id).name).toBe(path.name)
    expect(select.selectIds).toEqual([frame.id])
    undo.redo()
    expect(finder.findNode(path.id).name).toBe('first')
    expect(select.selectIds).toEqual([path.id])
  })

  it('merges a multi-transaction gesture and ignores empty steps without losing redo', () => {
    const { editor, path } = setup()
    const { undo, mutator, finder, select } = editor
    undo.beginGesture('drag')
    mutator.setMatrix(path, { ...path.matrix, tx: 10 })
    mutator.setMatrix(path, { ...path.matrix, tx: 20 })
    undo.finishGesture('move')
    undo.finishGesture()
    expect(undo.stack).toMatchObject([
      { stepId: expect.any(Number), description: 'move' },
    ])
    undo.undo()
    expect(finder.findNode(path.id).matrix).toEqual(path.matrix)
    undo.runStep('unchanged', () => mutator.setMatrix(path, path.matrix))
    undo.beginGesture('empty')
    select.select(path.id)
    undo.finishGesture()
    expect(undo.canUndo).toBe(false)
    expect(undo.canRedo).toBe(true)
    undo.redo()
    expect(finder.findNode(path.id).matrix.tx).toBe(20)
  })

  it('isolates partial writes on throw from earlier and later steps', () => {
    const { editor, path } = setup()
    const { undo, mutator, finder, yDoc } = editor
    const error = new Error('failed after writing')
    undo.runStep('earlier', () => mutator.setNodeFields(path.id, { lock: true }))
    expect(() =>
      undo.runStep('failed', () => {
        mutator.setDocName('committed before failure')
        throw error
      }),
    ).toThrow(error)
    undo.beginGesture('empty')
    undo.finishGesture()
    undo.runStep('later', () => mutator.setNodeFields(path.id, { name: 'later' }))
    expect(undo.stack.map((step) => step.description)).toEqual(['earlier', 'later'])
    undo.undo()
    expect(finder.findNode(path.id)).toMatchObject({ lock: true, name: path.name })
    undo.undo()
    expect(finder.findNode(path.id).lock).toBe(false)
    expect(yDoc.doc.meta.name).toBe('committed before failure')
  })

  it('finishes a pending gesture before another gesture, step or replay', () => {
    const { editor, path } = setup()
    const { undo, mutator, finder } = editor
    const rename = (name: string) => mutator.setNodeFields(path.id, { name })
    undo.beginGesture('first')
    rename('a')
    undo.beginGesture('second')
    rename('b')
    undo.runStep('third', () => rename('c'))
    undo.beginGesture('fourth')
    rename('d')
    undo.undo()
    expect(undo.stack.map((step) => step.description)).toEqual([
      'first',
      'second',
      'third',
      'fourth',
    ])
    expect(finder.findNode(path.id).name).toBe('c')
    undo.beginGesture('replace redo')
    rename('e')
    undo.redo()
    expect(finder.findNode(path.id).name).toBe('e')
    expect(undo.canRedo).toBe(false)
    undo.beginGesture('reset')
    rename('f')
    undo.setup()
    undo.finishGesture()
    expect(undo.stack).toEqual([])
  })

  it('filters nodes moved to another page before undoing a document edit', () => {
    const { editor, page, frame, path } = setup()
    const { creator, mutator, select, undo } = editor
    const other = creator.page()
    undo.untrack(() => mutator.addPage(other))
    select.replaceSelection({ [frame.id]: true, [path.id]: true })
    undo.runStep('rename and clear', () => {
      mutator.setNodeFields(frame.id, { name: 'renamed' })
      select.clearSelect()
    })
    undo.untrack(() => mutator.reparentNodes(other.id, [path]))
    undo.undo()
    expect(select.getSnapshot()).toEqual({
      selectPageId: page.id,
      selection: { [frame.id]: true },
    })
    select.restoreSnapshot({
      selectPageId: 'missing',
      selection: { [path.id]: true },
    })
    expect(select.getSnapshot()).toEqual({ selectPageId: page.id, selection: {} })
  })
})

it('keeps document rename untracked and normalizes the page background once', () => {
  const { editor, page, updates } = setup()
  const { pageAction, undo, finder, yDoc } = editor
  pageAction.renameDoc('Project')
  pageAction.setPageBackground(page.id, '  #ab12ef ')
  pageAction.setPageBackground(page.id, '#AB12EF')
  expect(updates).toHaveBeenCalledTimes(2)
  expect(finder.findPage(page.id).background).toBe('#AB12EF')
  expect(undo.stack).toMatchObject([{ description: 'change canvas background' }])
  undo.undo()
  expect(finder.findPage(page.id).background).toBeUndefined()
  expect(yDoc.doc.meta.name).toBe('Project')
  expect(undo.canUndo).toBe(false)
})

it('blocks live, queued and sync-reply document broadcasts while read-only', async () => {
  const { editor } = setup()
  const { yDoc } = editor
  const broadcasts = new Map<string, (payload: unknown) => void>()
  const send = vi.fn<RealtimeChannel['send']>()
  const channel: RealtimeChannel = {
    send,
    onBroadcast: (event, listener) => broadcasts.set(event, listener),
    onPresenceLeave: vi.fn(),
    onPresenceSync: vi.fn(),
    track: async () => {},
    subscribe: async () => {},
    close: async () => {},
  }
  vi.useFakeTimers()
  const realtime = new YRealtime(yDoc.yDoc, channel, () => !yDoc.saveBlocked)
  onTestFinished(async () => {
    await realtime.close()
    vi.useRealTimers()
  })
  await realtime.connect(async () => ({ clientId: yDoc.yDoc.clientID }))
  yDoc.set(['meta', 'name'], 'writable')
  vi.advanceTimersByTime(35)
  expect(send).toHaveBeenCalledWith('y-update', expect.anything())
  send.mockClear()
  yDoc.set(['meta', 'name'], 'queued')
  yDoc.integrityReport = { status: 'corrupted', issues: [] }
  vi.advanceTimersByTime(35)
  yDoc.set(['meta', 'name'], 'bypass')
  broadcasts.get('y-sync-step-1')!({
    from: 1,
    bytes: encodeBase64(Y.encodeStateVector(new Map())),
  })
  yDoc.integrityReport = undefined
  vi.advanceTimersByTime(35)
  expect(send).not.toHaveBeenCalledWith('y-update', expect.anything())
  expect(send).not.toHaveBeenCalledWith('y-sync-step-2', expect.anything())
  expect(send).toHaveBeenCalledWith('y-awareness', expect.anything())
})
