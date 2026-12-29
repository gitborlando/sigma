import type { RealtimeChannel, RealtimePresenceMeta } from '@sigma/api'
import { Y_CLOUD_ORIGIN, Y_REALTIME_ORIGIN } from 'src/shared/constant'
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness.js'
import * as Y from 'yjs'

export function encodeBase64(bytes: Uint8Array) {
  const chunks: string[] = []
  for (let offset = 0; offset < bytes.length; offset += 0x8000)
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 0x8000)))
  return btoa(chunks.join(''))
}

export function decodeBase64(base64: string) {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

type AwarenessChanges = { added: number[]; updated: number[]; removed: number[] }

export class YRealtime {
  readonly awareness: Awareness
  private readonly clientId: number
  private readonly changedClients = new Set<number>()
  private readonly updates: Uint8Array[] = []
  private updateTimer?: ReturnType<typeof setTimeout>
  private awarenessTimer?: ReturnType<typeof setTimeout>
  private subscribed = false
  private closed = false

  constructor(
    private readonly document: Y.Doc,
    private readonly channel: RealtimeChannel,
    private readonly canBroadcast: () => boolean = () => true,
  ) {
    this.clientId = document.clientID
    this.awareness = new Awareness(document)
    this.document.on('update', this.onUpdate)
    this.awareness.on('update', this.onAwarenessUpdate)

    this.onBinary('y-update', this.applyUpdate)
    this.onBinary('y-sync-step-2', this.applyUpdate)
    this.onBinary('y-sync-step-1', this.replyWithDiff)
    this.onBinary('y-awareness', (bytes) => {
      applyAwarenessUpdate(this.awareness, bytes, Y_REALTIME_ORIGIN)
    })
    this.channel.onPresenceLeave((presences) => {
      if (this.closed) return
      const leftClients = presences.map(({ clientId }) => clientId)
      removeAwarenessStates(this.awareness, leftClients, Y_REALTIME_ORIGIN)
    })
  }

  async connect(getPresence: () => Promise<RealtimePresenceMeta>) {
    const announce = () => {
      if (this.closed) return
      this.subscribed = true
      this.sendStateVector()
      this.sendAwareness([this.clientId])
      void getPresence()
        .then((presence) => {
          if (!this.closed) return this.channel.track(presence)
        })
        .catch((error) => console.warn('Failed to track realtime presence', error))
    }

    await this.channel.subscribe(announce)
    announce()
  }

  private onBinary(
    event: string,
    listener: (bytes: Uint8Array, from: number, to?: number) => void,
  ) {
    this.channel.onBroadcast(event, (payload) => {
      if (this.closed || !payload || typeof payload !== 'object') return
      if (!('bytes' in payload) || typeof payload.bytes !== 'string') return
      if (!('from' in payload) || typeof payload.from !== 'number') return
      const to = 'to' in payload ? payload.to : undefined
      if (to !== undefined && to !== this.clientId) return

      try {
        listener(decodeBase64(payload.bytes), payload.from, to)
      } catch (error) {
        console.warn(`Invalid realtime message (${event})`, error)
      }
    })
  }

  private sendBinary(event: string, bytes: Uint8Array, to?: number) {
    this.channel.send(event, { bytes: encodeBase64(bytes), from: this.clientId, to })
  }

  private applyUpdate = (bytes: Uint8Array) => {
    Y.applyUpdate(this.document, bytes, Y_REALTIME_ORIGIN)
  }

  private sendStateVector(to?: number) {
    this.sendBinary('y-sync-step-1', Y.encodeStateVector(this.document), to)
  }

  private replyWithDiff = (remoteVector: Uint8Array, from: number, to?: number) => {
    if (this.canBroadcast()) {
      const diff = Y.encodeStateAsUpdate(this.document, remoteVector)
      if (diff.byteLength > 2) this.sendBinary('y-sync-step-2', diff, from)
    }
    this.sendAwareness([this.clientId])

    // A joining peer can also have local edits that the room has not seen yet.
    if (to === undefined) this.sendStateVector(from)
  }

  private onUpdate = (update: Uint8Array, origin: unknown) => {
    if (
      !this.subscribed ||
      !this.canBroadcast() ||
      origin === Y_CLOUD_ORIGIN ||
      origin === Y_REALTIME_ORIGIN
    )
      return

    this.updates.push(update)
    this.updateTimer ??= setTimeout(this.flushUpdates, 35)
  }

  private flushUpdates = () => {
    clearTimeout(this.updateTimer)
    this.updateTimer = undefined
    if (!this.updates.length) return
    const updates = this.updates.splice(0)
    if (this.canBroadcast()) this.sendBinary('y-update', Y.mergeUpdates(updates))
  }

  private onAwarenessUpdate = (changes: AwarenessChanges, origin: unknown) => {
    if (!this.subscribed || origin === Y_REALTIME_ORIGIN) return

    const { added, updated, removed } = changes
    for (const clientId of [...added, ...updated, ...removed])
      if (clientId === this.clientId) this.changedClients.add(clientId)
    if (this.changedClients.size)
      this.awarenessTimer ??= setTimeout(this.flushAwareness, 50)
  }

  private sendAwareness(clientIds: number[]) {
    this.sendBinary('y-awareness', encodeAwarenessUpdate(this.awareness, clientIds))
  }

  private flushAwareness = () => {
    clearTimeout(this.awarenessTimer)
    this.awarenessTimer = undefined
    if (this.changedClients.size) this.sendAwareness([...this.changedClients])
    this.changedClients.clear()
  }

  async close() {
    if (this.closed) return
    this.closed = true

    this.flushUpdates()
    this.awareness.setLocalState(null)
    this.flushAwareness()
    this.document.off('update', this.onUpdate)
    this.awareness.off('update', this.onAwarenessUpdate)
    this.awareness.destroy()

    await this.channel.close()
  }
}
