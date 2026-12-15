import { Service } from '@gitborlando/di-service'
import { AuthAPI, FileAPI, RealtimeAPI } from '@sigma/api'
import { makeObservable, observable, runInAction } from 'mobx'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { YRealtime } from 'src/editor/y-adapter/y-realtime'
import { Y_CLOUD_ORIGIN, Y_REALTIME_ORIGIN } from 'src/shared/constant'
import * as Y from 'yjs'

const SAVE_INTERVAL = 10_000
const MAX_ATTEMPTS = 3

type SyncStatus = 'pending' | 'syncing' | 'synced' | 'error'

class FileSync {
  private dirty = false
  private generation = 0
  private revision?: number
  private requested = false
  private running?: Promise<void>
  private closed = false
  private initializing = true
  private ready!: Promise<void>
  private readonly timer: ReturnType<typeof setInterval>
  private readonly unregister: () => void
  private document: Y.Doc

  constructor(
    private readonly fileAPI: FileAPI,
    private readonly fileId: string,
    private readonly yDoc: YDoc,
    private readonly setStatus: (status: SyncStatus) => void,
  ) {
    this.document = yDoc.yDoc
    this.document.on('update', this.onUpdate)
    window.addEventListener('pagehide', this.onPageHide)
    this.unregister = yDoc.beforeDestroy$.hook(this.close)
    this.timer = setInterval(this.requestSync, SAVE_INTERVAL)
    this.ready = this.load()
  }

  async start() {
    await this.ready
  }

  private onUpdate = (_update: Uint8Array, origin: unknown) => {
    if (origin === Y_CLOUD_ORIGIN || origin === Y_REALTIME_ORIGIN) return
    this.dirty = true
    this.generation++
    this.setStatus('pending')
  }

  private async load() {
    try {
      const { content, revision } = await this.fileAPI.getContent(this.fileId)
      const remote = new Y.Doc()
      try {
        Y.applyUpdate(remote, content)
        Y.applyUpdate(this.document, content, Y_CLOUD_ORIGIN)
        this.dirty = !Y.equalSnapshots(Y.snapshot(this.document), Y.snapshot(remote))
      } finally {
        remote.destroy()
      }
      this.revision = revision
      this.setStatus(this.dirty ? 'pending' : 'synced')
    } catch (error) {
      console.error('Failed to load cloud file', error)
      this.dirty = this.document.getMap('doc').size > 0
      this.setStatus('error')
    } finally {
      this.initializing = false
    }
  }

  private onPageHide = () => {
    if (
      this.running ||
      this.initializing ||
      !this.dirty ||
      this.revision === undefined
    )
      return
    if (!this.document.getMap('doc').size) return
    const snapshot = Y.encodeStateAsUpdate(this.document)
    this.running = this.fileAPI
      .saveContent(this.fileId, snapshot, this.revision, true)
      .then(() => {})
      .catch((error) => console.error('Failed to send file on pagehide', error))
      .finally(() => {
        this.running = undefined
        if (this.requested) this.requestSync()
      })
  }

  requestSync = () => {
    this.requested = true
    if (this.running) return
    this.running = this.run().finally(() => {
      this.running = undefined
      if (this.closed) this.document.destroy()
      else if (this.requested) this.requestSync()
    })
  }

  private async run() {
    await this.ready
    try {
      do {
        this.requested = false
        await this.sync()
      } while (this.requested || this.dirty)
    } catch (error) {
      this.requested = false
      console.error('Failed to sync cloud file', error)
      this.setStatus('error')
    }
  }

  private async sync() {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const revision = await this.fileAPI.getRevision(this.fileId)
      if (revision !== this.revision) {
        const remote = await this.fileAPI.getContent(this.fileId)
        const check = new Y.Doc()
        try {
          Y.applyUpdate(check, remote.content)
          Y.applyUpdate(this.document, remote.content, Y_CLOUD_ORIGIN)
        } finally {
          check.destroy()
        }
        this.revision = remote.revision
      }
      if (!this.dirty) {
        this.setStatus('synced')
        return
      }
      if (!this.document.getMap('doc').size || this.revision === undefined)
        throw new Error('File content is unavailable')
      this.setStatus('syncing')
      const generation = this.generation
      const saved = await this.fileAPI.saveContent(
        this.fileId,
        Y.encodeStateAsUpdate(this.document),
        this.revision,
      )
      if (!saved) continue
      this.revision++
      this.dirty = this.generation !== generation
      this.setStatus(this.dirty ? 'pending' : 'synced')
      return
    }
    throw new Error('File changed repeatedly while saving')
  }

  close = () => {
    if (this.closed) return
    this.closed = true
    clearInterval(this.timer)
    window.removeEventListener('pagehide', this.onPageHide)
    this.unregister()
    this.document.off('update', this.onUpdate)
    if (!this.dirty && !this.running && !this.initializing) return
    const snapshot = Y.encodeStateAsUpdate(this.document)
    this.document = new Y.Doc()
    Y.applyUpdate(this.document, snapshot)
    this.requestSync()
  }
}

@reflection
export class YSync extends Service {
  @observable status: SyncStatus = 'syncing'
  private current?: FileSync
  private realtime?: YRealtime
  private unregisterRealtime?: () => void
  private disposed = false

  get awareness() {
    return this.realtime?.awareness
  }

  constructor(
    private readonly fileAPI: FileAPI,
    private readonly yDoc: YDoc,
    private readonly realtimeAPI: RealtimeAPI,
    private readonly authAPI: AuthAPI,
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(() => {
      this.disposed = true
      this.close()
    })
  }

  async setup(fileId: string) {
    if (this.disposed) return
    this.close()
    const sync = new FileSync(this.fileAPI, fileId, this.yDoc, (status) => {
      if (this.current === sync) runInAction(() => (this.status = status))
    })
    this.current = sync
    await sync.start()
    if (this.current === sync) void this.connectRealtime(fileId)
  }

  close() {
    this.current?.close()
    this.current = undefined
    this.closeRealtime()
  }

  private async connectRealtime(fileId: string) {
    let realtime: YRealtime | undefined
    try {
      const document = this.yDoc.yDoc
      const clientId = document.clientID
      const channel = this.realtimeAPI.joinFileRoom(fileId, String(clientId))
      realtime = new YRealtime(document, channel)
      this.realtime = realtime
      this.unregisterRealtime = this.yDoc.beforeDestroy$.hook(this.closeRealtime)
      await realtime.connect(async () => {
        const user = await this.authAPI.getUser().catch(() => null)
        return {
          clientId,
          userId: user?.id,
          userName: user?.name,
          userAvatar: user?.avatar,
        }
      })
    } catch (error) {
      if (this.realtime !== realtime) return
      console.warn('Failed to connect realtime collaboration', error)
      this.closeRealtime()
    }
  }

  private closeRealtime() {
    const realtime = this.realtime
    this.realtime = undefined
    this.unregisterRealtime?.()
    this.unregisterRealtime = undefined
    void realtime?.close().catch((error) => {
      console.warn('Failed to close realtime', error)
    })
  }
}
