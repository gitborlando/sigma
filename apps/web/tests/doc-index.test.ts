import type { YPlainPatch } from '@gitborlando/y-plain'
import { ServiceContainer } from '@gitborlando/di-service'
import { autorun } from 'mobx'
import { DocIndex } from 'src/editor/doc/doc-index'
import { GraphIndex, type StructureChange } from 'src/editor/doc/graph-index'
import type { OrderedEntry } from 'src/editor/doc/order-key'
import { GRAPHS } from 'src/shared/constant'
import { describe, expect, it, vi } from 'vitest'

const node = (id: string, parentId: string, index = 'a0') => ({
  id,
  type: 'node',
  belong: { parentId, index },
})

const replace = (...keys: YPlainPatch['keys']): YPlainPatch => ({
  type: 'replace',
  keys,
  value: undefined,
  oldValue: undefined,
})

const rootPatch = replace(GRAPHS)
const namePatch = replace(GRAPHS, 'node', 'name')
const typePatch = replace(GRAPHS, 'node', 'type')

const emptyChange = {
  reset: false,
  addedIds: new Set(),
  removedIds: new Set(),
  movedIds: new Set(),
  reorderedNodeIds: new Set(),
  affectedParentIds: new Set(),
  previousParents: new Map(),
}

const pressureParents = ['A', 'B', 'C', 'missing-parent']
const pressureKeys = ['YzZ', 'Yza', 'a0']
type PressureGraphs = Record<string, ReturnType<typeof node>>

const seededPicker = (seed: number) => (count: number) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return Math.floor((seed / 0x100000000) * count)
}

const generateTransaction = (
  graphs: PressureGraphs,
  pick: ReturnType<typeof seededPicker>,
) => {
  const patches: YPlainPatch[] = []
  const writes = 1 + pick(4)
  for (let write = 0; write < writes; write++) {
    const id = `node-${pick(18)}`
    const previous = graphs[id]
    const parentId = pressureParents[pick(pressureParents.length)]
    const key = pressureKeys[pick(pressureKeys.length)]
    if (!previous) {
      graphs[id] = node(id, parentId, key)
      patches.push({ type: 'add', keys: [GRAPHS, id], value: graphs[id] })
    } else if (pick(3) === 0) {
      delete graphs[id]
      patches.push({ type: 'remove', keys: [GRAPHS, id], oldValue: previous })
    } else {
      graphs[id] = node(id, pick(2) ? parentId : previous.belong.parentId, key)
      patches.push(replace(GRAPHS, id, 'belong'))
    }
  }
  return patches
}

const expectPressureChanges = (
  change: StructureChange,
  before: PressureGraphs,
  after: PressureGraphs,
) => {
  const previousParents = Object.values(before).filter(
    ({ id, belong }) => after[id]?.belong.parentId !== belong.parentId,
  )
  const added = Object.keys(after).filter((id) => !before[id])
  const removed = previousParents.filter(({ id }) => !after[id])
  const moved = previousParents.filter(({ id }) => after[id])
  const reordered = Object.values(after).filter(({ id, belong }) => {
    const previous = before[id]?.belong
    return previous?.parentId === belong.parentId && previous.index !== belong.index
  })

  expect(change).toEqual({
    reset: false,
    addedIds: new Set(added),
    removedIds: new Set(removed.map(({ id }) => id)),
    movedIds: new Set(moved.map(({ id }) => id)),
    reorderedNodeIds: new Set(reordered.map(({ id }) => id)),
    previousParents: new Map(
      previousParents.map(({ id, belong }) => [id, belong.parentId]),
    ),
    affectedParentIds: new Set([
      ...previousParents.map(({ belong }) => belong.parentId),
      ...[
        ...added,
        ...moved.map(({ id }) => id),
        ...reordered.map(({ id }) => id),
      ].map((id) => after[id].belong.parentId),
    ]),
  })
}

const expectPressureBuckets = (index: GraphIndex, graphs: PressureGraphs) => {
  const rebuilt = GraphIndex.fromGraphs(graphs)
  const indexedIds = new Set<string>()
  for (const parentId of pressureParents) {
    expect(index.entries(parentId)).toEqual(rebuilt.entries(parentId))
    expect(index.childIds(parentId)).toEqual(rebuilt.childIds(parentId))
    let previous: OrderedEntry | undefined
    for (const entry of index.entries(parentId)) {
      const { id, index: key } = entry
      expect(indexedIds.has(id)).toBe(false)
      if (previous)
        expect(
          previous.index < key || (previous.index === key && previous.id < id),
        ).toBe(true)
      expect(index.belongOf(id)).toEqual(graphs[id].belong)
      expect(index.belongOf(id)).toEqual(rebuilt.belongOf(id))
      indexedIds.add(id)
      previous = entry
    }
  }
  expect(indexedIds).toEqual(new Set(Object.keys(graphs)))
}

describe('GraphIndex', () => {
  it('indexes valid node belongs, including a missing parent, in native (index, id) order', () => {
    const index = GraphIndex.fromGraphs({
      z: node('z', 'A', 'YzZ'),
      a: node('a', 'A', 'YzZ'),
      Z: node('Z', 'A', 'YzZ'),
      firstIdLaterKey: node('firstIdLaterKey', 'A', 'Yza'),
      dangling: node('dangling', 'missing-parent'),
      emptyParent: node('emptyParent', ''),
      emptyIndex: node('emptyIndex', 'A', ''),
      noBelong: { id: 'noBelong', type: 'node' },
      malformed: {
        id: 'malformed',
        type: 'node',
        belong: { parentId: 'A', index: 1 },
      },
      primitive: { id: 'primitive', type: 'node', belong: 'A' },
      page: { ...node('page', 'A'), type: 'page' },
    })

    expect(index.childIds('A')).toEqual(['Z', 'a', 'z', 'firstIdLaterKey'])
    expect(index.childCount('A')).toBe(4)
    expect(index.parentOf('dangling')).toBe('missing-parent')
    expect(index.childIds('missing-parent')).toEqual(['dangling'])
    expect(index.belongOf('z')).toEqual({ parentId: 'A', index: 'YzZ' })
    for (const id of [
      'emptyParent',
      'emptyIndex',
      'noBelong',
      'malformed',
      'primitive',
      'page',
    ]) {
      expect(index.belongOf(id)).toBeUndefined()
    }
  })

  it('classifies all incremental changes without replacing unaffected snapshots', () => {
    const initialGraphs = {
      gone: node('gone', 'A'),
      moved: node('moved', 'B'),
      reordered: node('reordered', 'A'),
      stable: node('stable', 'stable-parent'),
    }
    const index = GraphIndex.fromGraphs(initialGraphs)
    const stable = index.childIds('stable-parent')
    const graphs = {
      new: node('new', 'A'),
      moved: node('moved', 'C'),
      reordered: node('reordered', 'A', 'a1'),
      stable: initialGraphs.stable,
    }
    const change = index.applyPatches(graphs, [
      { type: 'add', keys: [GRAPHS, 'new'], value: graphs.new },
      { type: 'remove', keys: [GRAPHS, 'gone'], oldValue: node('gone', 'A') },
      replace(GRAPHS, 'moved', 'belong'),
      replace(GRAPHS, 'reordered', 'belong', 'index'),
    ])

    expect(change).toEqual({
      reset: false,
      addedIds: new Set(['new']),
      removedIds: new Set(['gone']),
      movedIds: new Set(['moved']),
      reorderedNodeIds: new Set(['reordered']),
      affectedParentIds: new Set(['A', 'B', 'C']),
      previousParents: new Map([
        ['gone', 'A'],
        ['moved', 'B'],
      ]),
    })
    expect(index.childIds('A')).toEqual(['new', 'reordered'])
    expect(index.childIds('B')).toEqual([])
    expect(index.childIds('C')).toEqual(['moved'])
    expect(index.childIds('stable-parent')).toBe(stable)
  })

  it('treats invalidated or restored belongs as removals or additions', () => {
    const graph = node('node', 'A')
    const index = GraphIndex.fromGraphs({ node: graph })
    const patch = replace(GRAPHS, 'node', 'belong', 'parentId')

    graph.belong.parentId = ''
    expect(index.applyPatches({ node: graph }, [patch])).toEqual({
      ...emptyChange,
      removedIds: new Set(['node']),
      affectedParentIds: new Set(['A']),
      previousParents: new Map([['node', 'A']]),
    })
    expect(index.parentOf('node')).toBeUndefined()
    graph.belong.parentId = 'B'
    expect(index.applyPatches({ node: graph }, [patch])).toEqual({
      ...emptyChange,
      addedIds: new Set(['node']),
      affectedParentIds: new Set(['B']),
    })
  })

  it('rebuilds for a root patch and returns old/new parents and all previous belongs', () => {
    const index = GraphIndex.fromGraphs({
      node: node('node', 'A'),
      gone: node('gone', 'Z'),
    })
    const graphs = { node: node('node', 'B'), added: node('added', 'B') }

    expect(index.applyPatches(graphs, [namePatch, rootPatch])).toEqual({
      ...emptyChange,
      reset: true,
      previousParents: new Map([
        ['node', 'A'],
        ['gone', 'Z'],
      ]),
      affectedParentIds: new Set(['A', 'Z', 'B']),
    })
    expect(index.childIds('A')).toEqual([])
    expect(index.childIds('B')).toEqual(['added', 'node'])
    expect(index.parentOf('gone')).toBeUndefined()
  })

  it('ignores ordinary property patches and does not treat other roots as indexes', () => {
    const index = GraphIndex.fromGraphs({ node: node('node', 'A') })
    const children = index.childIds('A')
    const patches = [
      namePatch,
      replace(GRAPHS, 'node', 'matrix'),
      replace(GRAPHS, 'node', 'fills', 0),
      replace(GRAPHS, 'node', 'meta'),
      replace('meta'),
      replace('elsewhere', 'node', 'belong'),
    ]

    expect(index.applyPatches({ node: node('node', 'B') }, patches)).toEqual(
      emptyChange,
    )
    expect(index.childIds('A')).toBe(children)
    expect(index.childIds('B')).toEqual([])
  })

  it('reconciles indexes when a graph type changes', () => {
    const graphs = { node: node('node', 'A') }
    const index = GraphIndex.fromGraphs(graphs)
    graphs.node.type = 'page'
    expect(index.applyPatches(graphs, [typePatch])).toMatchObject({
      removedIds: new Set(['node']),
      affectedParentIds: new Set(['A']),
    })
    expect(index.childIds('A')).toEqual([])

    graphs.node.type = 'node'
    expect(index.applyPatches(graphs, [typePatch])).toMatchObject({
      addedIds: new Set(['node']),
      affectedParentIds: new Set(['A']),
    })
    expect(index.childIds('A')).toEqual(['node'])
  })

  it('ignores add/delete and A→B→A, but reconciles A→B→C directly', () => {
    const index = GraphIndex.fromGraphs({
      roundTrip: node('roundTrip', 'A'),
      moved: node('moved', 'A'),
    })
    const parentPatch = (
      id: string,
      before: string,
      after: string,
    ): YPlainPatch => ({
      type: 'replace',
      keys: [GRAPHS, id, 'belong', 'parentId'],
      oldValue: before,
      value: after,
    })
    const change = index.applyPatches(
      { roundTrip: node('roundTrip', 'A'), moved: node('moved', 'C') },
      [
        { type: 'add', keys: [GRAPHS, 'transient'], value: node('transient', 'B') },
        parentPatch('roundTrip', 'A', 'B'),
        parentPatch('moved', 'A', 'B'),
        parentPatch('roundTrip', 'B', 'A'),
        parentPatch('moved', 'B', 'C'),
        {
          type: 'remove',
          keys: [GRAPHS, 'transient'],
          oldValue: node('transient', 'B'),
        },
      ],
    )

    expect(change).toEqual({
      ...emptyChange,
      movedIds: new Set(['moved']),
      affectedParentIds: new Set(['A', 'C']),
      previousParents: new Map([['moved', 'A']]),
    })
    expect(index.childIds('A')).toEqual(['roundTrip'])
    expect(index.childIds('B')).toEqual([])
    expect(index.childIds('C')).toEqual(['moved'])
  })

  it('publishes frozen snapshots that cannot be mutated through the returned arrays or entries', () => {
    const index = GraphIndex.fromGraphs({ node: node('node', 'A') })
    const ids = index.childIds('A')
    const entries = index.entries('A')

    for (const snapshot of [
      ids,
      entries,
      entries[0],
      index.belongOf('node'),
      index.childIds('missing'),
      index.entries('missing'),
    ]) {
      expect(Object.isFrozen(snapshot)).toBe(true)
    }
    expect(Reflect.set(ids, 0, 'corrupt')).toBe(false)
    expect(Reflect.set(entries[0], 'index', 'corrupt')).toBe(false)
    index.applyPatches({}, [replace(GRAPHS, 'node')])
    expect(index.childIds('A')).toEqual([])
    expect(ids).toEqual(['node'])
    expect(entries).toEqual([{ id: 'node', index: 'a0' }])
  })

  it('reconciles 500 seeded transactions with collisions, moves, reorders, additions and removals', () => {
    const pick = seededPicker(20261221)
    const graphs: PressureGraphs = {}
    const index = new GraphIndex()
    const exercised = new Set<string>()
    for (let step = 0; step < 500; step++) {
      const priorGraphs = { ...graphs }
      const populated = pressureParents.filter((parentId) =>
        index.childCount(parentId),
      )
      const patches = generateTransaction(graphs, pick)
      const change = index.applyPatches(graphs, patches)

      expectPressureChanges(change, priorGraphs, graphs)
      expectPressureBuckets(index, graphs)
      for (const parentId of populated) {
        if (index.childCount(parentId)) continue
        expect(change.affectedParentIds.has(parentId)).toBe(true)
        exercised.add('empty parent')
      }
      for (const category of [
        'addedIds',
        'removedIds',
        'movedIds',
        'reorderedNodeIds',
      ] as const) {
        if (change[category].size) exercised.add(category)
      }
      for (const parentId of pressureParents) {
        const keys = index.entries(parentId).map(({ index: key }) => key)
        if (keys.length > new Set(keys).size) exercised.add('collision')
      }
    }
    expect(exercised).toEqual(
      new Set([
        'addedIds',
        'removedIds',
        'movedIds',
        'reorderedNodeIds',
        'collision',
        'empty parent',
      ]),
    )
  })
})

describe('DocIndex', () => {
  it('keeps methods bound when called after destructuring', () => {
    const index = new DocIndex()
    index.rebuild({ node: node('node', 'A') })
    const { observedChildIds, applyPatches, childIds } = index

    expect(observedChildIds('A')).toEqual(['node'])
    applyPatches({ node: node('node', 'B') }, [rootPatch])
    expect(childIds('B')).toEqual(['node'])
  })

  it('clears subscriptions and atoms when its service container is disposed', () => {
    const container = new ServiceContainer({ index: DocIndex })
    const index = container.resolve('index')
    const onChange = vi.fn()
    const unhook = index.structureChange$.hook(onChange)
    const disposeAutorun = autorun(() => index.observedChildIds('A'))

    expect(index['parentAtomMap'].size).toBe(1)
    container.dispose()
    expect(index['parentAtomMap'].size).toBe(0)
    index.rebuild({ node: node('node', 'A') })
    expect(onChange).not.toHaveBeenCalled()
    disposeAutorun()
    unhook()
  })

  it('observes children by parent and ignores ordinary changes', () => {
    const index = new DocIndex()
    const graphs = { node: node('node', 'A') }
    index.rebuild(graphs)
    const observeA = vi.fn(() => [
      index.observedChildIds('A'),
      index.observedChildCount('A'),
    ])
    const observeB = vi.fn(() => index.observedChildCount('B'))
    const signal = vi.fn()
    const disposers = [
      autorun(observeA),
      autorun(observeB),
      index.structureChange$.hook(signal),
    ]
    observeA.mockClear()
    observeB.mockClear()

    index.applyPatches(graphs, [namePatch])
    expect(observeA).not.toHaveBeenCalled()
    expect(observeB).not.toHaveBeenCalled()
    expect(signal).not.toHaveBeenCalled()
    index.applyPatches({ ...graphs, added: node('added', 'A') }, [
      replace(GRAPHS, 'added'),
    ])

    expect(observeA).toHaveBeenCalledTimes(1)
    expect(observeA).toHaveLastReturnedWith([['added', 'node'], 2])
    expect(observeB).not.toHaveBeenCalled()
    expect(signal).toHaveBeenCalledTimes(1)
    disposers.forEach((dispose) => dispose())
  })

  it('cleans up unobserved atoms and permits resubscription', () => {
    const index = new DocIndex()
    const observe = vi.fn(() => index.observedChildIds('A'))
    const dispose = autorun(observe)
    expect(index['parentAtomMap'].has('A')).toBe(true)
    dispose()
    expect(index['parentAtomMap'].has('A')).toBe(false)

    const unsubscribe = autorun(observe)
    index.applyPatches({ node: node('node', 'A') }, [replace(GRAPHS, 'node')])

    expect(observe).toHaveBeenCalledTimes(3)
    expect(observe).toHaveLastReturnedWith(['node'])
    unsubscribe()
    expect(index['parentAtomMap'].has('A')).toBe(false)
  })

  it('notifies all observed parent atoms on reset, even removed and never populated parents', () => {
    const index = new DocIndex()
    index.rebuild({ node: node('node', 'A') })
    const observeA = vi.fn(() => index.observedChildIds('A'))
    const observeB = vi.fn(() => index.observedChildIds('B'))
    const observeEmpty = vi.fn(() => index.observedChildIds('empty'))
    const disposers = [autorun(observeA), autorun(observeB), autorun(observeEmpty)]

    index.applyPatches({ node: node('node', 'B') }, [rootPatch])

    for (const observe of [observeA, observeB, observeEmpty])
      expect(observe).toHaveBeenCalledTimes(2)
    expect(observeA).toHaveLastReturnedWith([])
    expect(observeB).toHaveLastReturnedWith(['node'])
    expect(observeEmpty).toHaveLastReturnedWith([])
    disposers.forEach((dispose) => dispose())
  })

  it('direct applyPatches notifies MobX before the signal, both reading the finalized index', () => {
    const index = new DocIndex()
    index.rebuild({ node: node('node', 'A') })
    const notifications: Array<[string, readonly string[], string | undefined]> = []
    const dispose = autorun(() => {
      notifications.push([
        'mobx',
        index.observedChildIds('B'),
        index.parentOf('node'),
      ])
    })
    const unhook = index.structureChange$.hook(() => {
      notifications.push(['signal', index.childIds('B'), index.parentOf('node')])
    })
    notifications.length = 0

    index.applyPatches({ node: node('node', 'B', 'a2') }, [
      replace(GRAPHS, 'node', 'belong'),
    ])

    expect(notifications).toEqual([
      ['mobx', ['node'], 'B'],
      ['signal', ['node'], 'B'],
    ])
    expect(index.entries('B')).toEqual([{ id: 'node', index: 'a2' }])
    expect(index.childCount('B')).toBe(1)
    expect(index.belongOf('node')).toEqual({ parentId: 'B', index: 'a2' })
    dispose()
    unhook()
  })
})
