import autoBind from 'auto-bind'
import { makeObservable, observable, runInAction } from 'mobx'
import { Service, inject } from '@gitborlando/di-service'
import { Signal } from '@gitborlando/signal'
import { AuthAPI, FileAPI, RealtimeAPI } from '@sigma/api'
import { DocIntegrity } from 'src/editor/doc/integrity'
import { Setting } from 'src/editor/setting'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { YRealtime } from 'src/editor/y-adapter/y-realtime'
import { DOC_MAP_KEY, Y_CLOUD_ORIGIN } from 'src/shared/constant'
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
  private loadFailed = false
  readonly ready: Promise<boolean>
  private readonly timer: ReturnType<typeof setInterval>
  private readonly unregister: () => void
  private readonly document: Y.Doc

  constructor(
    private readonly fileAPI: FileAPI,
    private readonly fileId: string,
    private readonly yDoc: YDoc,
    private readonly setStatus: (status: SyncStatus) => void,
    private readonly onSaved: (fileId: string) => void,
    shouldAutoSave: () => boolean,
  ) {
    this.document = yDoc.yDoc

    this.document.on('update', this.onUpdate)
    window.addEventListener('pagehide', this.onPageHide)
    this.unregister = yDoc.beforeDestroy$.hook(this.close)
    this.timer = setInterval(() => {
      if (shouldAutoSave() && !this.yDoc.saveBlocked) this.requestSync()
    }, SAVE_INTERVAL)

    this.ready = this.load()
  }

  private onUpdate = (_update: Uint8Array, origin: unknown) => {
    if (origin === Y_CLOUD_ORIGIN) return

    this.dirty = true
    this.generation++
    this.setStatus(this.yDoc.saveBlocked ? 'error' : 'pending')
  }

  private async load() {
    try {
      const { content, revision } = await this.fileAPI.getContent(this.fileId)
      if (this.closed) return false

      const remote = new Y.Doc()
      try {
        Y.applyUpdate(remote, content)
        Y.applyUpdate(this.document, content, Y_CLOUD_ORIGIN)

        const report = this.yDoc.checkIntegrity()
        if (report.status === 'corrupted') {
          this.setStatus('error')
          console.error('Corrupted cloud file', this.fileId, report.issues)
          return true
        }

        this.dirty = !Y.equalSnapshots(Y.snapshot(this.document), Y.snapshot(remote))
      } finally {
        remote.destroy()
      }

      this.revision = revision
      this.setStatus(this.dirty ? 'pending' : 'synced')
    } catch (error) {
      if (this.closed) return false
      console.error('Failed to load cloud file', error)
      this.loadFailed = this.document.getMap(DOC_MAP_KEY).size === 0
      this.dirty = !this.loadFailed
      this.setStatus('error')
    }
    return !this.loadFailed
  }

  private canSave() {
    const report = this.yDoc.saveBlocked
      ? this.yDoc.integrityReport
      : DocIntegrity.inspect(this.yDoc.doc)
    if (report?.status !== 'corrupted') return true

    runInAction(() => (this.yDoc.integrityReport = report))
    this.setStatus('error')
    console.error('Blocked saving corrupted document', this.fileId, report.issues)
    return false
  }

  private onPageHide = () => {
    if (this.running || !this.dirty || this.revision === undefined) return
    if (!this.canSave()) return

    const snapshot = Y.encodeStateAsUpdate(this.document)
    const generation = this.generation

    this.running = this.fileAPI
      .saveContent(this.fileId, snapshot, this.revision, true)
      .then((saved) => {
        if (saved) this.finishSave(generation)
      })
      .catch((error) => console.error('Failed to send file on pagehide', error))
      .finally(() => {
        this.running = undefined
        if (this.requested) this.requestSync()
      })
  }

  requestSync = () => {
    if (this.closed) return

    this.requested = true
    if (this.running) return this.running

    return (this.running = this.run().finally(() => {
      this.running = undefined
      if (this.requested) this.requestSync()
    }))
  }

  private finishSave(generation: number) {
    if (this.revision !== undefined) this.revision++
    this.dirty = this.generation !== generation
    this.setStatus(this.dirty ? 'pending' : 'synced')
    this.onSaved(this.fileId)
  }

  private async run() {
    await this.ready

    try {
      do {
        this.requested = false
        if (!(await this.sync())) return
      } while (this.requested || this.dirty)
    } catch (error) {
      this.requested = false
      console.error('Failed to sync cloud file', error)
      this.setStatus('error')
    }
  }

  private async sync() {
    if (this.closed) return false
    if (this.yDoc.saveBlocked) return this.canSave()

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const revision = await this.fileAPI.getRevision(this.fileId)
      if (this.closed) return false

      const changed = revision !== this.revision
      if (changed) {
        const remote = await this.fileAPI.getContent(this.fileId)
        if (this.closed) return false

        Y.applyUpdate(this.document, remote.content, Y_CLOUD_ORIGIN)
        this.revision = remote.revision
      }

      if ((changed || this.dirty) && !this.canSave()) return false
      if (!this.dirty) {
        this.setStatus('synced')
        return true
      }

      if (this.revision === undefined) throw new Error('File content is unavailable')
      this.setStatus('syncing')

      const generation = this.generation
      const saved = await this.fileAPI.saveContent(
        this.fileId,
        Y.encodeStateAsUpdate(this.document),
        this.revision,
      )
      if (!saved) continue

      this.finishSave(generation)
      return true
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

    this.onPageHide()
  }
}

export class YSync extends Service {
  @observable status: SyncStatus = 'syncing'
  readonly saved$ = Signal.create<string>()
  private current?: FileSync
  private realtime?: YRealtime
  private unregisterRealtime?: () => void
  private disposed = false

  get awareness() {
    return this.realtime?.awareness
  }

  constructor(
    private readonly fileAPI = inject(FileAPI),
    private readonly yDoc = inject(YDoc),
    private readonly realtimeAPI = inject(RealtimeAPI),
    private readonly authAPI = inject(AuthAPI),
    private readonly setting = inject(Setting),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(() => {
      this.disposed = true
      this.close()
    })
  }

  async setup(fileId: string): Promise<boolean> {
    if (this.disposed) return false
    this.close()

    const sync = new FileSync(
      this.fileAPI,
      fileId,
      this.yDoc,
      (status) => {
        if (this.current === sync) runInAction(() => (this.status = status))
      },
      (savedFileId) => this.saved$.dispatch(savedFileId),
      () => this.setting.values.autosave,
    )

    this.current = sync
    const loaded = await sync.ready
    if (this.current !== sync) return false
    if (!loaded) {
      this.close()
      return false
    }
    void this.connectRealtime(fileId)
    return true
  }

  saveNow() {
    return this.current?.requestSync()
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
      realtime = new YRealtime(document, channel, () => !this.yDoc.saveBlocked)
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
