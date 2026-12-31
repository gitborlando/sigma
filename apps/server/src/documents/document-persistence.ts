import type { Document } from '@hocuspocus/server'
import { DOC_MAP_KEY, GRAPHS, YDocCodec } from '@sigma/doc-core'
import * as Y from 'yjs'
import type { DocumentStore } from '#server/documents/document-store'
import { HttpError } from '#server/shared/errors'

const defaults = {
  debounceMs: 1000,
  maxWaitMs: 5000,
  retryBaseMs: 2000,
  retryMaxMs: 30000,
  compactAfterUpdates: 50,
  compactAfterBytes: 1024 * 1024,
}
export type PersistenceOptions = Partial<typeof defaults>
type LoadedDocument = Awaited<ReturnType<DocumentStore['load']>>

const changesStructure = (event: Y.YEvent<Y.AbstractType<unknown>>) => {
  const [section, key, field] = event.path

  if (!section) return true
  if (section === 'meta') {
    return key === 'pageIds' || (!key && event.changes.keys.has('pageIds'))
  }
  if (section !== GRAPHS) return false
  if (!key || field === 'belong') return true
  if (!(event instanceof Y.YMapEvent)) return false

  return ['id', 'type', 'variant', 'belong'].some((name) =>
    event.keysChanged.has(name),
  )
}

class Room {
  private readonly document: Document
  private readonly store: DocumentStore
  private readonly options: typeof defaults
  private headSeq: number
  private pendingUpdates: Uint8Array[] = []
  private uncompactedCount: number
  private uncompactedBytes: number
  private structuralDirty = false
  private timer?: NodeJS.Timeout
  private deadline?: NodeJS.Timeout
  private retryTimer?: NodeJS.Timeout
  private retryCount = 0
  private disposed = false
  private chain = Promise.resolve()
  corrupted: boolean
  deleted = false

  constructor(
    document: Document,
    store: DocumentStore,
    options: typeof defaults,
    loaded: LoadedDocument,
    corrupted: boolean,
  ) {
    this.document = document
    this.store = store
    this.options = options
    this.headSeq = loaded.headSeq
    this.uncompactedCount = loaded.updates.length
    this.uncompactedBytes = loaded.updates.reduce(
      (sum, update) => sum + update.byteLength,
      0,
    )
    this.corrupted = corrupted

    document.getMap(DOC_MAP_KEY).observeDeep(this.inspectChanges)
    document.on('update', this.collect)
  }

  private inspectChanges = (events: Y.YEvent<Y.AbstractType<unknown>>[]) => {
    this.structuralDirty ||= events.some(changesStructure)
  }

  private collect = (update: Uint8Array) => {
    if (this.corrupted || this.deleted) return

    this.pendingUpdates.push(update)
    clearTimeout(this.timer)
    this.timer = setTimeout(this.scheduleFlush, this.options.debounceMs)
    this.deadline ??= setTimeout(this.scheduleFlush, this.options.maxWaitMs)
  }

  private scheduleFlush = () => {
    this.clearTimers()
    if (this.deleted || this.corrupted || this.disposed) return

    void this.flush().catch(console.error)
  }

  private scheduleRetry() {
    if (
      this.deleted ||
      this.corrupted ||
      this.disposed ||
      !this.pendingUpdates.length
    )
      return

    const { retryBaseMs, retryMaxMs } = this.options
    const delay = Math.min(retryBaseMs * 2 ** this.retryCount, retryMaxMs)
    this.retryCount++
    this.retryTimer = setTimeout(this.scheduleFlush, delay)
  }

  private clearTimers() {
    clearTimeout(this.timer)
    clearTimeout(this.deadline)
    clearTimeout(this.retryTimer)
    this.timer = this.deadline = this.retryTimer = undefined
  }

  dispose() {
    this.disposed = true
    this.retryCount = 0
    this.clearTimers()
    this.document.off('update', this.collect)
    this.document.getMap(DOC_MAP_KEY).unobserveDeep(this.inspectChanges)
  }

  flush(requestId?: string, unloading = false) {
    const write = this.chain.then(() => this.commit(requestId, unloading))
    this.chain = write.then(
      () => {},
      (error) => {
        const code = error instanceof HttpError ? error.code : 'PERSIST_FAILED'
        this.document.broadcastStateless(
          JSON.stringify({ type: 'persist-error', code, requestId }),
        )
      },
    )

    return write
  }

  private checkIntegrity() {
    if (this.deleted) throw new HttpError(410, 'FILE_DELETED', 'File is in trash')

    if (!this.corrupted && this.structuralDirty) {
      this.corrupted = YDocCodec.inspectYDoc(this.document).status === 'corrupted'
      this.structuralDirty = false
    }
    if (!this.corrupted) return

    for (const connection of this.document.getConnections())
      connection.readOnly = true

    throw new HttpError(409, 'DOCUMENT_CORRUPTED', 'Document structure is corrupted')
  }

  private async commit(requestId: string | undefined, unloading: boolean) {
    this.clearTimers()
    this.checkIntegrity()

    if (this.pendingUpdates.length) {
      await this.append(requestId)
    } else if (requestId !== undefined) {
      this.document.broadcastStateless(
        JSON.stringify({ type: 'persisted', seq: this.headSeq, requestId }),
      )
    }

    await this.compactIfNeeded(unloading)
    return this.headSeq
  }

  private async compactIfNeeded(unloading: boolean) {
    // An edit during append is not part of headSeq. Leave compaction to its flush.
    if (this.pendingUpdates.length || this.deleted || !this.uncompactedCount) return
    if (
      !unloading &&
      this.uncompactedCount < this.options.compactAfterUpdates &&
      this.uncompactedBytes < this.options.compactAfterBytes
    )
      return

    try {
      await this.store.compact(
        this.document.name,
        this.headSeq,
        Y.encodeStateAsUpdate(this.document),
      )
      this.uncompactedCount = this.uncompactedBytes = 0
    } catch (error) {
      // The append is durable. Retry compaction on the next flush.
      console.error(error)
    }
  }

  private async append(requestId?: string) {
    const count = this.pendingUpdates.length
    const merged = Y.mergeUpdates(this.pendingUpdates)
    const name = YDocCodec.readMetaName(this.document)
    let committed

    try {
      committed = await this.store.appendUpdates(this.document.name, merged, {
        name,
      })
    } catch (error) {
      if (!(error instanceof HttpError && error.status < 500)) this.scheduleRetry()
      throw error
    }

    this.retryCount = 0
    this.pendingUpdates.splice(0, count)
    this.headSeq = committed.seq
    this.uncompactedCount++
    this.uncompactedBytes += merged.byteLength

    this.document.broadcastStateless(
      JSON.stringify({ type: 'persisted', ...committed, requestId }),
    )
  }
}

export class DocumentPersistence {
  private readonly rooms = new Map<string, Room>()
  private readonly store: DocumentStore
  private readonly options: typeof defaults

  constructor(store: DocumentStore, options?: PersistenceOptions) {
    this.store = store
    this.options = { ...defaults, ...options }
  }

  attach(document: Document, loaded: LoadedDocument, corrupted: boolean) {
    const room = new Room(document, this.store, this.options, loaded, corrupted)
    this.rooms.set(document.name, room)

    // beforeUnloadDocument can be cancelled by a concurrent reconnect.
    document.once('destroy', () => {
      try {
        room.dispose()
      } finally {
        this.rooms.delete(document.name)
      }
    })
  }

  room(fileId: string) {
    return this.rooms.get(fileId)
  }

  flush(fileId: string, requestId?: string) {
    const room = this.rooms.get(fileId)
    if (!room) throw new Error('Document is not loaded')

    return room.flush(requestId)
  }

  async unload(fileId: string) {
    const room = this.rooms.get(fileId)
    if (!room || room.corrupted || room.deleted) return

    try {
      await room.flush(undefined, true)
    } catch (error) {
      if (!room.corrupted && !room.deleted) throw error
    }
  }
}
