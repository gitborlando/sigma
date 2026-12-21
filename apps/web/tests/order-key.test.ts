import { OrderKey, type OrderedEntry } from 'src/editor/doc/order-key'
import { describe, expect, it } from 'vitest'

const siblings = [
  { id: 'first', index: 'a0' },
  { id: 'second', index: 'a1' },
  { id: 'third', index: 'a2' },
]

const expectBetween = (keys: readonly string[], before?: string, after?: string) => {
  const bounds = [...(before ? [before] : []), ...keys, ...(after ? [after] : [])]
  for (let position = 1; position < bounds.length; position++) {
    expect(bounds[position - 1] < bounds[position]).toBe(true)
  }
}

const expectPlan = (
  entries: OrderedEntry[],
  ids: string[],
  before?: string,
  after?: string,
) => {
  expect(entries.map(({ id }) => id)).toEqual(ids)
  expectBetween(
    entries.map(({ index }) => index),
    before,
    after,
  )
}

describe('OrderKey', () => {
  it('compares indexes and tie-breaking IDs by native string order', () => {
    expect(OrderKey.compare('YzZ', 'Yza')).toBe(-1)
    expect(OrderKey.compare('Yza', 'YzZ')).toBe(1)
    expect(OrderKey.compare('YzZ', 'YzZ')).toBe(0)
    expect(
      OrderKey.compareEntries({ id: 'a', index: 'YzZ' }, { id: 'Z', index: 'Yza' }),
    ).toBe(-1)
    expect(
      OrderKey.compareEntries({ id: 'Z', index: 'a0' }, { id: 'a', index: 'a0' }),
    ).toBe(-1)
  })

  it.each([
    { slot: 0, before: undefined, after: 'a0' },
    { slot: 1, before: 'a0', after: 'a1' },
    { slot: 3, before: 'a2', after: undefined },
  ])('generates only incoming keys at slot $slot', ({ slot, before, after }) => {
    expectBetween([OrderKey.between(before, after)], before, after)
    expectBetween(OrderKey.manyBetween(before, after, 3), before, after)
    expectPlan(OrderKey.planInsert(siblings, slot, ['new']), ['new'], before, after)
    const ids = ['new3', 'new1', 'new2']
    expectPlan(OrderKey.planInsert(siblings, slot, ids), ids, before, after)
  })

  it('supports unbounded insertion and empty input', () => {
    expect(OrderKey.between()).toBe(OrderKey.between(null, null))
    expect(OrderKey.manyBetween(null, null, 0)).toEqual([])
    expectPlan(OrderKey.planInsert([], 0, ['one', 'two']), ['one', 'two'])
    expect(OrderKey.planInsert(siblings, 1, [])).toEqual([])
  })

  it.each([-1, 1.5, NaN, Infinity])('rejects an invalid key count %s', (count) => {
    expect(() => OrderKey.manyBetween(null, null, count)).toThrow(/count/)
  })

  it('rekeys two equal entries and a single insertion between neighbors', () => {
    const crowded = [
      siblings[0],
      siblings[1],
      { id: 'tied', index: 'a1' },
      siblings[2],
    ]

    expectPlan(
      OrderKey.planInsert(crowded, 2, ['new']),
      ['second', 'new', 'tied'],
      'a0',
      'a2',
    )
  })

  it('expands both sides of a longer same-key run when inserting multiple nodes', () => {
    const tied = ['a', 'b', 'c', 'd'].map((id) => ({ id, index: 'a1' }))
    const crowded = [siblings[0], ...tied, siblings[2]]

    expectPlan(
      OrderKey.planInsert(crowded, 3, ['new2', 'new1']),
      ['a', 'b', 'new2', 'new1', 'c', 'd'],
      'a0',
      'a2',
    )
    expect(crowded).toEqual([siblings[0], ...tied, siblings[2]])
  })

  it('rekeys same-key runs that touch one or both unbounded ends', () => {
    const tied = ['a', 'b'].map((id) => ({ id, index: 'a1' }))
    const ids = ['a', 'new', 'b']

    expectPlan(
      OrderKey.planInsert([...tied, siblings[2]], 1, ['new']),
      ids,
      undefined,
      'a2',
    )
    expectPlan(OrderKey.planInsert([siblings[0], ...tied], 2, ['new']), ids, 'a0')
    expectPlan(OrderKey.planInsert(tied, 1, ['new']), ids)
  })

  it('plans single and multiple moves in remaining-list coordinates', () => {
    expectPlan(OrderKey.planReorder(siblings, ['first'], 2), ['first'], 'a2')
    expectPlan(
      OrderKey.planReorder(siblings, ['third', 'first'], 1),
      ['third', 'first'],
      'a1',
    )
    expectPlan(OrderKey.planReorder(siblings, ['third'], 1), ['third'], 'a0', 'a1')
  })

  it.each([
    {
      siblings: [
        { id: 'before', index: 'a0' },
        { id: 'occupied-a', index: 'a1' },
        { id: 'occupied-b', index: 'a1' },
        { id: 'moving', index: 'a2' },
        { id: 'after', index: 'a3' },
      ],
      movingIds: ['moving'],
      slot: 2,
      expectedIds: ['occupied-a', 'moving', 'occupied-b'],
    },
    {
      siblings: [
        { id: 'before', index: 'a0' },
        { id: 'occupied-a', index: 'a1' },
        { id: 'occupied-b', index: 'a1' },
        { id: 'moving-a', index: 'a2' },
        { id: 'moving-b', index: 'a3' },
        { id: 'after', index: 'a4' },
      ],
      movingIds: ['moving-a', 'moving-b'],
      slot: 2,
      expectedIds: ['occupied-a', 'moving-a', 'moving-b', 'occupied-b'],
    },
  ])(
    'rekeys moves into a same-key collision run',
    ({ siblings, movingIds, slot, expectedIds }) => {
      const plan = OrderKey.planReorder(siblings, movingIds, slot)
      expect(plan.map(({ id }) => id)).toEqual(expectedIds)

      const rewritten = new Map(siblings.map((entry) => [entry.id, entry]))
      for (const entry of plan) rewritten.set(entry.id, entry)
      const ordered = [...rewritten.values()].sort(OrderKey.compareEntries)
      expect(ordered.map(({ id }) => id)).toEqual([
        'before',
        ...expectedIds,
        'after',
      ])
      for (let position = 1; position < ordered.length; position++) {
        expect(ordered[position - 1].index < ordered[position].index).toBe(true)
      }
    },
  )

  it.each([-1, 4, 0.5, NaN, Infinity])(
    'rejects an invalid insertion slot %s',
    (slot) => {
      expect(() => OrderKey.planInsert(siblings, slot, ['new'])).toThrow(/slot/)
    },
  )

  it('rejects invalid IDs, reversed indexes, and a slot outside the remaining list', () => {
    expect(() => OrderKey.planInsert(siblings, 1, ['new', 'new'])).toThrow(
      /Duplicate incoming ID/,
    )
    expect(() => OrderKey.planInsert(siblings, 1, ['first'])).toThrow(
      /already exists/,
    )
    expect(() => OrderKey.planInsert([...siblings].reverse(), 1, ['new'])).toThrow(
      /nondecreasing/,
    )
    expect(() => OrderKey.planReorder(siblings, ['missing'], 1)).toThrow(
      /not a sibling/,
    )
    expect(() => OrderKey.planReorder(siblings, ['first', 'first'], 1)).toThrow(
      /Duplicate moving ID/,
    )
    expect(() => OrderKey.planReorder(siblings, ['first'], 3)).toThrow(/slot/)
  })
})
