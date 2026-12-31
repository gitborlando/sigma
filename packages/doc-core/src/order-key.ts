import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing'

export type OrderedEntry = { readonly id: string; readonly index: string }

export class OrderKey {
  static isValid(key: string): boolean {
    if (!key || /[^0-9A-Za-z]/.test(key)) return false

    try {
      generateKeyBetween(key, null)
      return true
    } catch {
      return false
    }
  }

  static compare(firstKey: string, secondKey: string) {
    if (firstKey < secondKey) return -1
    if (firstKey > secondKey) return 1
    return 0
  }

  static compareEntries(first: OrderedEntry, second: OrderedEntry) {
    return (
      OrderKey.compare(first.index, second.index) ||
      OrderKey.compare(first.id, second.id)
    )
  }

  static between(before?: string | null, after?: string | null) {
    return generateKeyBetween(before ?? null, after ?? null)
  }

  static manyBetween(
    before: string | null | undefined,
    after: string | null | undefined,
    count: number,
  ) {
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new Error(`Invalid key count: ${count}`)
    }
    return generateNKeysBetween(before ?? null, after ?? null, count)
  }

  static planInsert(
    siblings: readonly OrderedEntry[],
    slot: number,
    incomingIds: readonly string[],
  ): OrderedEntry[] {
    if (!Number.isInteger(slot) || slot < 0 || slot > siblings.length) {
      throw new Error(`Invalid insertion slot: ${slot}`)
    }
    if (!incomingIds.length) return []

    this.validateInsert(siblings, incomingIds)
    const before = siblings[slot - 1]
    const after = siblings[slot]
    if (before && after && before.index === after.index) {
      return this.rekeyCollision(siblings, slot, incomingIds, before.index)
    }

    const keys = this.manyBetween(before?.index, after?.index, incomingIds.length)
    return incomingIds.map((id, position) => ({ id, index: keys[position] }))
  }

  static planReorder(
    siblings: readonly OrderedEntry[],
    movingIds: readonly string[],
    slot: number,
  ): OrderedEntry[] {
    const siblingIds = new Set(siblings.map(({ id }) => id))
    const moving = new Set(movingIds)
    if (moving.size !== movingIds.length) throw new Error('Duplicate moving ID')

    for (const id of moving) {
      if (!siblingIds.has(id)) throw new Error(`Moving ID is not a sibling: ${id}`)
    }

    const remaining = siblings.filter(({ id }) => !moving.has(id))
    return this.planInsert(remaining, slot, movingIds)
  }

  private static validateInsert(
    siblings: readonly OrderedEntry[],
    incomingIds: readonly string[],
  ) {
    const incoming = new Set(incomingIds)
    if (incoming.size !== incomingIds.length) {
      throw new Error('Duplicate incoming ID')
    }

    let previousKey: string | undefined
    for (const { id, index } of siblings) {
      if (incoming.has(id)) throw new Error(`Incoming ID already exists: ${id}`)
      if (previousKey !== undefined && previousKey > index) {
        throw new Error('Sibling indexes must be in nondecreasing order')
      }
      previousKey = index
    }
  }

  private static rekeyCollision(
    siblings: readonly OrderedEntry[],
    slot: number,
    incomingIds: readonly string[],
    sharedKey: string,
  ) {
    let start = slot - 1
    let end = slot + 1
    while (start > 0 && siblings[start - 1].index === sharedKey) start--
    while (end < siblings.length && siblings[end].index === sharedKey) end++

    const ids = [
      ...siblings.slice(start, slot).map(({ id }) => id),
      ...incomingIds,
      ...siblings.slice(slot, end).map(({ id }) => id),
    ]
    const keys = this.manyBetween(
      siblings[start - 1]?.index,
      siblings[end]?.index,
      ids.length,
    )
    return ids.map((id, position) => ({ id, index: keys[position] }))
  }
}
