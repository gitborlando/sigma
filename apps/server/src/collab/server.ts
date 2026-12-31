import {
  Hocuspocus,
  type Document,
  type onAuthenticatePayload,
  type onStatelessPayload,
} from '@hocuspocus/server'
import { DOC_MAP_KEY, YDocCodec } from '@sigma/doc-core'
import * as Y from 'yjs'
import { z } from 'zod'
import type { Actor, AuthSessionService } from '#server/auth/index'
import {
  DocumentPersistence,
  type PersistenceOptions,
} from '#server/documents/document-persistence'
import type { DocumentStore } from '#server/documents/document-store'
import type { FileAccess, FileRole } from '#server/files/file-access'

type Context = { actor: Actor | null; fileId: string; role: FileRole }
const hydration = Symbol('hydration')
const fileName = z
  .string()
  .uuid()
  .refine((id) => id === id.toLowerCase())
const flushRequest = z.object({ type: z.literal('flush'), requestId: z.string() })

const parseFlushRequest = (payload: string) => {
  let message: unknown
  try {
    message = JSON.parse(payload)
  } catch {
    return
  }

  return flushRequest.safeParse(message).data
}

export class CollabServer {
  readonly hocuspocus: Hocuspocus<Context>
  readonly persistence: DocumentPersistence
  private readonly store: DocumentStore
  private shuttingDown = false

  constructor(
    sessions: AuthSessionService,
    access: FileAccess,
    store: DocumentStore,
    options?: PersistenceOptions,
  ) {
    this.store = store
    this.persistence = new DocumentPersistence(store, options)

    this.hocuspocus = new Hocuspocus<Context>({
      onAuthenticate: (request) => this.authenticate(sessions, access, request),
      onLoadDocument: async ({ document, connectionConfig }) => {
        const corrupted = await this.hydrate(document)
        if (corrupted) connectionConfig.readOnly = true
      },
      beforeHandleMessage: async ({ documentName, connection }) => {
        const room = this.persistence.room(documentName)
        if (room?.deleted || room?.corrupted) connection.readOnly = true
      },
      onStateless: (message) => this.handleFlush(message),
      beforeUnloadDocument: ({ documentName }) => this.unload(documentName),
    })
  }

  private async authenticate(
    sessions: AuthSessionService,
    access: FileAccess,
    {
      documentName,
      requestHeaders,
      connectionConfig,
    }: onAuthenticatePayload<Context>,
  ) {
    const fileId = fileName.parse(documentName)
    const actor = await sessions.getActor(requestHeaders)
    const { role } = await access.requireRead(actor, fileId)

    if (this.shuttingDown) throw new Error('Server shutting down')

    connectionConfig.readOnly =
      role === 'viewer' || !!this.persistence.room(fileId)?.corrupted
    return { actor, fileId, role }
  }

  private async handleFlush({
    connection,
    documentName,
    payload,
  }: onStatelessPayload) {
    if (connection.readOnly) return

    const flush = parseFlushRequest(payload)
    if (!flush) return

    await this.persistence.flush(documentName, flush.requestId).catch(console.error)
  }

  private async unload(documentName: string) {
    try {
      await this.persistence.unload(documentName)
    } catch (error) {
      console.error(error)
      if (!this.shuttingDown) throw error
    }
  }

  private async hydrate(document: Document) {
    const loaded = await this.store.load(document.name)

    Y.applyUpdate(document, loaded.snapshot, hydration)
    for (const update of loaded.updates) Y.applyUpdate(document, update, hydration)

    const report = YDocCodec.inspectYDoc(document)
    if (report.status === 'repairable') {
      const meta = document.getMap<Y.Map<unknown>>(DOC_MAP_KEY).get('meta')!
      const vector = Y.encodeStateVector(document)

      document.transact(
        () => meta.set('pageIds', Y.Array.from(report.repairedPageIds)),
        hydration,
      )
      const repair = Y.encodeStateAsUpdate(document, vector)
      const { seq } = await this.store.appendUpdates(document.name, repair)
      loaded.headSeq = seq
      loaded.updates.push(Buffer.from(repair))
    }

    const corrupted = report.status === 'corrupted'
    this.persistence.attach(document, loaded, corrupted)
    return corrupted
  }

  closeFile(fileId: string, reason = 'File deleted') {
    const room = this.persistence.room(fileId)
    if (room) room.deleted = true

    const document = this.hocuspocus.documents.get(fileId)
    for (const connection of document?.getConnections() ?? []) {
      connection.close({ code: 4404, reason })
    }
  }

  evictNonOwners(fileId: string, ownerId: string) {
    const document = this.hocuspocus.documents.get(fileId)
    for (const connection of document?.getConnections() ?? []) {
      if (connection.context.actor?.id === ownerId) continue

      connection.readOnly = true
      connection.close({ code: 4403, reason: 'Sharing changed' })
    }
  }

  async destroy() {
    this.shuttingDown = true
    const server = this.hocuspocus
    await Promise.allSettled(server.loadingDocuments.values())

    try {
      await Promise.all(
        [...server.documents.keys()].map((id) => this.persistence.unload(id)),
      )
    } finally {
      for (const document of server.documents.values()) {
        if (server.shouldUnloadDocument(document))
          await server.unloadDocument(document)
      }
      await server.destroy()
    }
  }
}
