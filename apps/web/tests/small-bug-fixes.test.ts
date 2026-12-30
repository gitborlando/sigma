import { ServiceContainer } from '@gitborlando/di-service'
import { Dragger } from '@gitborlando/toolkit/browser'
import { createTraverser } from '@gitborlando/toolkit/traverser'
import { NodeAction } from 'src/editor/action/node'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { RenderTree } from 'src/editor/render/tree'
import type { RenderSurface } from 'src/editor/render/surface'
import { Select } from 'src/editor/select'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { Uploader } from 'src/global/resource/uploader'
import en from 'src/shared/i18n/locales/en.json'
import zh from 'src/shared/i18n/locales/zh.json'
import { afterEach, assert, expect, it, onTestFinished, vi } from 'vitest'
import * as Y from 'yjs'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))
vi.mock('src/editor/render/elem/drawer', () => ({ ElemDrawer: class {} }))
vi.mock('src/editor/render/tree', () => ({ RenderTree: class {} }))

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

type Branch = { id: string; children?: Branch[] }
const forest = [
  {
    id: 'root',
    children: [{ id: 'branch', children: [{ id: 'leaf' }] }, { id: 'sibling' }],
  },
  { id: 'other' },
]

it('assigns direct parents and stops across children, siblings and roots', () => {
  const visits: [string, Branch | undefined][] = []
  createTraverser<Branch>({
    enter(node, ctx) {
      visits.push([node.id, ctx.parent])
      if (node.id === 'branch') ctx.stopPropagation()
    },
  }).traverse(forest)

  expect(visits).toEqual([
    ['root', undefined],
    ['branch', forest[0]],
  ])
})

it('preserves pruning through both traversal middlewares', () => {
  const visited: string[] = []
  createTraverser<Branch>({
    enter(node) {
      visited.push(node.id)
      return node.id !== 'branch'
    },
  })
    .useAncestors()
    .useForwardRef()
    .traverse(forest)

  expect(visited).toEqual(['root', 'branch', 'sibling', 'other'])
})

const setupWindow = () => {
  vi.stubGlobal(
    'window',
    Object.assign(new EventTarget(), { innerWidth: 1200, innerHeight: 800 }),
  )
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 0),
  )
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
}

it.each(['mouseup', 'dispose'])('handles pending drag movement on %s', (ending) => {
  setupWindow()
  const move = vi.fn()
  const end = vi.fn()
  const dragger = new Dragger({ useRafThrottle: true }).onMove(move).onDestroy(end)
  dragger.start({ clientX: 10, clientY: 20 })
  for (const movementX of [3, 5]) {
    window.dispatchEvent(
      Object.assign(new Event('mousemove'), { movementX, movementY: -2 }),
    )
  }
  expect(move).not.toHaveBeenCalled()
  if (ending === 'dispose') dragger.dispose()
  window.dispatchEvent(new Event('mouseup'))
  expect(cancelAnimationFrame).toHaveBeenCalledWith(0)
  if (ending === 'dispose') {
    expect(move).not.toHaveBeenCalled()
    expect(end).not.toHaveBeenCalled()
    return
  }

  expect(move).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ delta: { x: 8, y: -4 } }),
  )
  expect(end).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ moved: true, shift: { x: 8, y: -4 } }),
  )
})

const setupEditor = () => {
  const services = new ServiceContainer(
    {
      index: DocIndex,
      finder: DocFinder,
      yDoc: YDoc,
      helper: DocHelper,
      select: Select,
      viewport: StageViewport,
      creator: DocCreator,
      undo: Undo,
      mutator: DocMutator,
      textEditor: StageTextEditor,
      nodeAction: NodeAction,
    },
    {
      providers: [
        { provide: RenderTree, useValue: {} },
        { provide: ElemDrawer, useValue: { textBreaker: { breakText: () => [] } } },
      ],
    },
  )
  onTestFinished(() => services.dispose())
  return services
}

const setupText = () => {
  const services = setupEditor()
  const creator = services.resolve('creator')
  const doc = creator.doc()
  const page = doc.graphs[doc.meta.pageIds[0]]
  assert(page.type === 'page')
  const text = creator.text({ content: 'original' })
  creator.addChild(doc, page, text)
  creator.addPageToDoc(doc, creator.page())
  const yDoc = services.resolve('yDoc')
  yDoc.create(doc)
  services.resolve('select').selectPage(page.id)
  const undo = services.resolve('undo')
  undo.setup()
  return { services, yDoc, undo, textId: text.id }
}

it.each(['adopt', 'unchanged', 'commit', 'cancel', 'consume'])(
  'handles remote text changes on %s',
  async (choice) => {
    const { services, yDoc, undo, textId } = setupText()
    const editor = services.resolve('textEditor')
    const action = services.resolve('nodeAction')
    action.startTextEdit(textId)
    if (choice !== 'unchanged') editor.updateDraft('mine')
    expect(editor.hasRemoteConflict).toBe(false)

    const peer = setupEditor()
    const remote = peer.resolve('yDoc')
    await remote.open('peer', { persist: false })
    Y.applyUpdate(remote.yDoc, Y.encodeStateAsUpdate(yDoc.yDoc))
    peer.resolve('mutator').setNodeFields<S.Text>(textId, { content: 'latest' })
    Y.applyUpdate(yDoc.yDoc, Y.encodeStateAsUpdate(remote.yDoc), 'remote')
    expect(editor.hasRemoteConflict).toBe(true)

    if (choice === 'adopt') editor.adoptRemote()
    else if (choice === 'cancel') editor.cancel()
    else if (choice === 'consume')
      expect(editor.consumeDraft()).toEqual({
        nodeId: textId,
        content: 'mine',
        changed: true,
        remoteChanged: true,
      })
    else action.commitTextEdit()

    expect(editor.hasRemoteConflict).toBe(false)
    expect(editor.editingNodeId).toBe('')
    expect(editor.draftContent).toBe('')
    if (choice === 'commit') {
      expect(yDoc.doc.graphs[textId]).toMatchObject({ content: 'mine' })
      undo.undo()
    } else expect(undo.stack).toHaveLength(0)
    expect(yDoc.doc.graphs[textId]).toMatchObject({ content: 'latest' })
  },
)

it('round-trips the entire project through JSON without losing page or node fields', () => {
  const { yDoc } = setupText()
  expect(JSON.parse(JSON.stringify(yDoc.doc))).toStrictEqual(yDoc.doc)
})

it('keeps both locales symmetric and translates the missing editor keys', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort())
  for (const key of [
    'print doc of one page',
    'rename node',
    'change image fill',
    'moved nodes',
    'lock aspect ratio',
  ] as const) {
    expect(en[key]).toBeTruthy()
    expect(zh[key]).toBeTruthy()
  }
})

it.each([
  [4, -7, false, -4, 7],
  [0, 7, true, -7, 0],
  [4, 0, true, -4, 0],
  [4, 7, true, -4, 0],
] as const)(
  'pans with wheel (%i, %i), shift=%s',
  (deltaX, deltaY, shiftKey, tx, ty) => {
    setupWindow()
    const viewport = setupEditor().resolve('viewport')
    const canvas = new EventTarget()
    const surface = {
      addEvent(type: string, listener: EventListener) {
        canvas.addEventListener(type, listener)
        return () => canvas.removeEventListener(type, listener)
      },
    }
    try {
      viewport.onWheelZoom(surface as RenderSurface)
      canvas.dispatchEvent(
        Object.assign(new Event('wheel'), { deltaX, deltaY, shiftKey }),
      )
      expect(viewport.sceneMatrix).toMatchObject({ tx, ty })
    } finally {
      viewport.dispose()
    }
  },
)

const setupPicker = () => {
  vi.useFakeTimers()
  vi.stubGlobal('window', new EventTarget())
  const uploader = new Uploader()
  const input = Object.assign(new EventTarget(), {
    value: '',
    files: [] as File[],
    click: vi.fn(),
  })
  uploader.setInputRef(input as unknown as HTMLInputElement)
  onTestFinished(() => uploader.dispose())
  return { input, uploader, open: () => uploader.open({ accept: 'image/*' }) }
}

it('allows the same file twice and gives change priority over the focus fallback', async () => {
  const { input, open } = setupPicker()
  const file = new File(['image'], 'a.png')
  for (let attempt = 0; attempt < 2; attempt++) {
    const selection = open()
    expect(input.value).toBe('')
    input.value = file.name
    input.files = [file]
    window.dispatchEvent(new Event('focus'))
    input.dispatchEvent(new Event('change'))
    expect((await selection)[0]).toBe(file)
    expect(vi.getTimerCount()).toBe(0)
  }
})

it('settles replaced, cancelled, focus-only and disposed pickers', async () => {
  const { input, uploader, open } = setupPicker()
  const replaced = open()
  window.dispatchEvent(new Event('focus'))
  const cancelled = open()
  expect(await replaced).toEqual([])
  expect(vi.getTimerCount()).toBe(0)
  input.dispatchEvent(new Event('cancel'))
  expect(await cancelled).toEqual([])

  const fallback = open()
  window.dispatchEvent(new Event('focus'))
  vi.runAllTimers()
  expect(await fallback).toEqual([])
  const disposed = open()
  window.dispatchEvent(new Event('focus'))
  uploader.dispose()
  expect(await disposed).toEqual([])
  expect(vi.getTimerCount()).toBe(0)
})

it('delays URL revocation and releases all remaining downloads on disposal', () => {
  vi.useFakeTimers()
  vi.stubGlobal('document', { createElement: () => ({ click: vi.fn() }) })
  const revoke = vi.spyOn(URL, 'revokeObjectURL')
  const create = vi.spyOn(URL, 'createObjectURL')
  const uploader = new Uploader()
  const file = new File(['download'], 'a.png')
  uploader.download(file.name, file)
  expect(revoke).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1000)
  expect(revoke).toHaveBeenCalledExactlyOnceWith(create.mock.results[0].value)
  uploader.download(file.name, file)
  uploader.download(file.name, file)
  uploader.dispose()
  expect(revoke.mock.calls.flat()).toEqual(
    create.mock.results.map(({ value }) => value),
  )
  expect(vi.getTimerCount()).toBe(0)
})

it('refreshes changed geometry and evicts the least recently used rectangle', () => {
  const services = setupEditor()
  const helper = services.resolve('helper')
  const node = services.resolve('creator').rect()
  let previous = helper.getMRect(node)
  expect(helper.getMRect(node)).toBe(previous)
  for (const change of [
    { width: 351 },
    { height: 432 },
    { matrix: { ...node.matrix, tx: 25 } },
    { aspectRatio: 2 },
  ]) {
    Object.assign(node, change)
    const refreshed = helper.getMRect(node)
    expect(refreshed).not.toBe(previous)
    previous = refreshed
  }

  const oldest = { ...node, id: 'oldest' }
  const evicted = helper.getMRect(oldest)
  for (let i = 0; i < 1998; i++) helper.getMRect({ ...node, id: `rect-${i}` })
  expect(helper.getMRect(node)).toBe(previous)
  helper.getMRect({ ...node, id: 'newest' })
  expect(helper.getMRect(oldest)).not.toBe(evicted)
  expect(helper.getMRect(node)).toBe(previous)
  helper.dispose()
  expect(helper.getMRect(node)).not.toBe(previous)
})
