import { Service } from '@gitborlando/di-service'
import { HocuspocusProvider } from '@hocuspocus/provider'
import { buildCollabUrl } from 'src/global/api/client'
import type { Awareness } from 'y-protocols/awareness'
import * as Y from 'yjs'

export type CollabOptions = {
  fileId: string
  document: Y.Doc
  readOnly: boolean
  onSynced(): void
  onReadOnly(): void
  onClose(code: number): void
  onStateless(payload: string): void
}

export type CollabConnection = {
  awareness: Awareness | null
  isRemoteOrigin(origin: unknown): boolean
  sendStateless(payload: string): void
  destroy(): void
}

export class CollabAPI extends Service {
  connect(options: CollabOptions): CollabConnection {
    // Never include a damaged or read-only local cache in the sync-step reply.
    const inbound = options.readOnly ? new Y.Doc() : undefined
    const receive = (update: Uint8Array) =>
      Y.applyUpdate(options.document, update, inbound)
    inbound?.on('update', receive)
    let readOnly = options.readOnly
    let ready = false
    const notifyReady = () => {
      if (ready || !provider.synced || (!readOnly && provider.hasUnsyncedChanges))
        return
      ready = true
      options.onSynced()
    }
    const provider = new HocuspocusProvider({
      name: options.fileId,
      document: inbound ?? options.document,
      url: buildCollabUrl(),
      onAuthenticated: ({ scope }) => {
        if (scope !== 'readonly') return
        readOnly = true
        options.onReadOnly()
      },
      onAuthenticationFailed: () => options.onClose(401),
      onSynced: notifyReady,
      onUnsyncedChanges: notifyReady,
      onStateless: ({ payload }) => options.onStateless(payload),
      onClose: ({ event }) => {
        ready = false
        // Hocuspocus v4 document CLOSE frames transmit only the reason.
        if (event.reason === 'File deleted') return options.onClose(4404)
        if (event.reason === 'Sharing changed') return options.onClose(4403)
        options.onClose(event.code)
      },
    })
    return {
      awareness: provider.awareness,
      isRemoteOrigin: (origin) =>
        origin === provider || (inbound !== undefined && origin === inbound),
      sendStateless: (payload) => {
        provider.flushPendingUpdates()
        provider.sendStateless(payload)
      },
      destroy: () => {
        provider.destroy()
        inbound?.off('update', receive)
        inbound?.destroy()
      },
    }
  }
}
