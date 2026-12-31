import { inject, Service } from '@gitborlando/di-service'
import autoBind from 'auto-bind'
import { action, makeObservable, observable, runInAction } from 'mobx'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { AuthAPI } from 'src/global/api/auth'
import { ApiError, NetworkError } from 'src/global/api/client'
import { CollabAPI, type CollabConnection } from 'src/global/api/collab'
import { FileAPI, type FileRole, type FileDto } from 'src/global/api/file'
import { StorageAPI } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'
import { DOC_MAP_KEY } from 'src/shared/constant'
import { z } from 'zod'

type SyncStatus = 'pending' | 'syncing' | 'synced' | 'error'
type SaveResult = 'synced' | 'offline' | 'error'
type CloudSession = {
  fileId: string
  account: string
  onConnected: (connection: CollabConnection) => void
  docEpoch: number
  onEpochChange: () => void
  onEdited: () => void
}

const receipt = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('persisted'),
    seq: z.number().int().nonnegative(),
    requestId: z.string().optional(),
  }),
  z.object({
    type: z.literal('persist-error'),
    code: z.string(),
    requestId: z.string().optional(),
  }),
])

export class YSync extends Service {
  @observable private documentStatus: SyncStatus = 'syncing'
  @observable private checkingAssets = false
  lastSeq = 0
  @observable role?: FileRole
  @observable visibility?: FileDto['visibility']
  private session?: CloudSession
  private connection?: CollabConnection
  private connected = false
  private generation = 0
  private unsubscribe?: () => void
  private finishOpening?: (ready: boolean) => void
  private flush?: {
    requestId: string
    generation: number
    promise: Promise<SaveResult>
    finish: (result: SaveResult) => void
  }

  constructor(
    private readonly fileAPI = inject(FileAPI),
    private readonly yDoc = inject(YDoc),
    private readonly collabAPI = inject(CollabAPI),
    private readonly authAPI = inject(AuthAPI),
    private readonly assets = inject(AssetStore),
    private readonly storage = inject(StorageAPI),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(this.close)
  }

  get status(): SyncStatus {
    if (!this.session || this.documentStatus === 'error') return this.documentStatus

    const images = this.assets.uploadState(this.session.fileId)
    if (images.failed) return 'error'
    if (images.pending || this.checkingAssets) return 'pending'

    return this.documentStatus
  }

  @action private setStatus(status: SyncStatus) {
    this.documentStatus = status
  }

  @action private setAccess(role?: FileRole, visibility?: FileDto['visibility']) {
    this.role = role
    this.visibility = visibility
  }

  async updateVisibility(visibility: FileDto['visibility']) {
    const session = this.session
    if (!session || this.role !== 'owner') return

    const file = await this.fileAPI.updateFile(session.fileId, { visibility })
    if (this.session === session) this.setAccess(this.role, file.visibility)
  }

  async setup(
    fileId: string,
    onConnected: CloudSession['onConnected'],
    onEdited: CloudSession['onEdited'],
    onEpochChange: CloudSession['onEpochChange'],
  ) {
    this.close()
    this.lastSeq = 0
    this.generation = 0
    this.setStatus('syncing')

    const session = {
      fileId,
      onConnected,
      onEdited,
      onEpochChange,
      docEpoch: this.fileAPI.knownEpoch(fileId),
      account: this.authAPI.getCachedUser()?.id ?? 'guest',
    }
    this.session = session
    const role = await this.fetchAccess(session)
    if (this.session !== session) return false

    await this.yDoc.open(`cloud:${session.account}:${fileId}:v${session.docEpoch}`)
    if (this.session !== session) return false

    return this.openCache(session, role)
  }

  private async fetchAccess(session: CloudSession) {
    try {
      const user = await this.authAPI.getUser()
      if (this.session !== session) return

      session.account = user?.id ?? 'guest'
      const file = await this.fileAPI.getFile(session.fileId)
      if (this.session !== session) return

      session.docEpoch = file.docEpoch
      this.setAccess(file.role, file.visibility)
      return file.role
    } catch (error) {
      if (!(error instanceof NetworkError)) throw error
    }
  }

  private async openCache(session: CloudSession, role?: FileRole) {
    const cached = this.hasContent()
    if (!role && !cached) return false

    if (cached) this.inspect()
    const persistence = this.yDoc.persistence!
    if (role) await persistence.set('role', role)
    const viewer = (role ?? (await persistence.get('role'))) === 'viewer'
    if (this.session !== session) return false

    if (viewer && !this.yDoc.readOnly) this.yDoc.setReadOnlyReason('permission')
    this.unsubscribe = this.yDoc.onUpdate(this.onUpdate)
    if (!role) {
      this.setStatus('error')
      window.addEventListener('online', this.reauthorize)
      return true
    }

    const ready = new Promise<boolean>((resolve) => {
      this.finishOpening = resolve
    })
    this.connect(session)
    return ready
  }

  private hasContent() {
    return this.yDoc.yDoc.getMap(DOC_MAP_KEY).size > 0
  }

  private inspect() {
    if (this.yDoc.integrityReport?.status === 'corrupted') return
    if (this.yDoc.checkIntegrity({ allowRepair: false }).status !== 'corrupted')
      return

    this.yDoc.setReadOnlyReason('corrupted')
    this.setStatus('error')
  }

  private connect(session: CloudSession) {
    let opened = false
    let reconnect: AbortController | undefined
    const connection = this.collabAPI.connect({
      fileId: session.fileId,
      document: this.yDoc.yDoc,
      readOnly: this.yDoc.readOnly,
      onReadOnly: () => {
        if (this.connection === connection && !this.yDoc.readOnly)
          this.yDoc.setReadOnlyReason('permission')
      },
      onClose: (code) => {
        reconnect?.abort()
        if (this.connection === connection) this.onClose(code)
      },
      onSynced: () => {
        if (this.connection !== connection) return
        if (opened) {
          reconnect = new AbortController()
          return void this.refreshAccess(session, connection, reconnect.signal)
        }

        opened = true
        this.onSynced(session, connection)
      },
      onStateless: (payload) => {
        if (this.connection === connection) this.onStateless(payload)
      },
    })
    this.connection = connection
  }

  private onSynced(session: CloudSession, connection: CollabConnection) {
    this.connected = true
    this.inspect()
    session.onConnected(connection)
    this.finishOpening?.(this.hasContent())
    this.finishOpening = undefined
    if (this.yDoc.readOnly) return

    this.setStatus('pending')
    void this.checkAssets(session, connection)
    void this.requestFlush()
  }

  @action private async checkAssets(
    session: CloudSession,
    connection: CollabConnection,
  ) {
    this.checkingAssets = true
    const uploaded = await this.flushPending(session)
    if (this.connection !== connection) return

    runInAction(() => {
      this.checkingAssets = false
      // Individual upload failures are tracked by AssetStore until retried.
      if (!uploaded && !this.assets.uploadState(session.fileId).failed)
        this.documentStatus = 'error'
    })
  }

  private onUpdate(_update: Uint8Array, origin: unknown) {
    if (this.yDoc.readOnly) return
    if (this.connection?.isRemoteOrigin(origin)) return
    if (this.yDoc.persistence && origin === this.yDoc.persistence) return

    this.generation++
    this.session?.onEdited()
    this.setStatus('pending')
  }

  private onClose(code: number) {
    this.connected = false
    this.flush?.finish('offline')
    this.setStatus('error')
    if (code === 4403 || code === 4404 || code === 401) {
      this.disconnect()
      if (code === 4404) this.yDoc.setReadOnlyReason('deleted')
      else this.yDoc.setReadOnlyReason('auth-expired')
      if (code === 4403) return void this.reauthorize()
    }
    this.finishOpening?.(this.hasContent() && code !== 401 && code !== 4404)
    this.finishOpening = undefined
  }

  private async reauthorize() {
    const session = this.session
    if (!session || this.connection) return

    window.removeEventListener('online', this.reauthorize)
    await this.refreshAccess(session)
  }

  private async refreshAccess(
    session: CloudSession,
    connection?: CollabConnection,
    signal?: AbortSignal,
  ) {
    const expired = () =>
      this.session !== session || this.connection !== connection || signal?.aborted

    try {
      const user = await this.authAPI.getUser()
      if ((user?.id ?? 'guest') !== session.account)
        throw new ApiError(401, 'ACCOUNT_CHANGED', 'Account changed')

      const file = await this.fileAPI.getFile(session.fileId)
      if (expired()) return
      if (session.docEpoch !== file.docEpoch) return session.onEpochChange()

      const changed = (file.role === 'viewer') !== (this.role === 'viewer')
      await this.yDoc.persistence!.set('role', file.role)
      if (expired()) return

      this.setAccess(file.role, file.visibility)
      if (connection && !changed) return this.onSynced(session, connection)

      this.disconnect()
      if (this.yDoc.readOnlyReason !== 'corrupted')
        this.yDoc.setReadOnlyReason(file.role === 'viewer' ? 'permission' : null)
      this.connect(session)
    } catch (error) {
      if (expired()) return

      this.accessFailed(error)
    }
  }

  private accessFailed(error: unknown) {
    this.disconnect()
    this.setStatus('error')
    if (error instanceof NetworkError)
      window.addEventListener('online', this.reauthorize)
    if (error instanceof ApiError) {
      if (error.status === 403) this.yDoc.setReadOnlyReason('permission')
      else if ([404, 410].includes(error.status))
        this.yDoc.setReadOnlyReason('deleted')
      else this.yDoc.setReadOnlyReason('auth-expired')
    }

    this.finishOpening?.(false)
    this.finishOpening = undefined
    console.error('Failed to reauthorize collaboration', error)
  }

  private onStateless(payload: string) {
    let message: unknown
    try {
      message = JSON.parse(payload)
    } catch {
      return
    }

    const parsed = receipt.safeParse(message)
    if (!parsed.success) return

    const ack = parsed.data
    const flush = this.flush
    if (ack.type === 'persist-error') {
      if (ack.code === 'DOCUMENT_CORRUPTED') this.yDoc.setReadOnlyReason('corrupted')
      if (ack.code === 'FILE_DELETED') this.yDoc.setReadOnlyReason('deleted')
      this.setStatus('error')
      if (this.yDoc.readOnly || !ack.requestId || flush?.requestId === ack.requestId)
        flush?.finish('error')
      return
    }

    this.persisted(ack.seq, ack.requestId)
  }

  private persisted(seq: number, requestId?: string) {
    if (!this.connected || this.yDoc.readOnly) return

    const flush = this.flush
    // An unsolicited seq cannot prove which local updates the append included.
    if (!flush || flush.requestId !== requestId) {
      if (!flush && this.documentStatus !== 'synced') void this.requestFlush()
      return
    }

    this.lastSeq = seq
    flush.finish('synced')
    if (flush.generation !== this.generation) {
      this.setStatus('pending')
      void this.requestFlush()
      return
    }
    this.setStatus('synced')
  }

  private requestFlush(): Promise<SaveResult> {
    if (this.yDoc.readOnly) return Promise.resolve('error')
    if (!this.connected || !this.connection) return Promise.resolve('offline')
    if (this.flush) return this.flush.promise

    const requestId = crypto.randomUUID()
    let resolve!: (result: SaveResult) => void
    const promise = new Promise<SaveResult>((done) => {
      resolve = done
    })
    const finish = (result: SaveResult) => {
      clearTimeout(timeout)
      this.flush = undefined
      resolve(result)
    }
    const timeout = setTimeout(() => {
      this.setStatus('error')
      finish('error')
    }, 15000)
    this.flush = { requestId, generation: this.generation, promise, finish }

    try {
      this.connection.sendStateless(JSON.stringify({ type: 'flush', requestId }))
    } catch (error) {
      finish('error')
      this.setStatus('error')
      console.error('Failed to request persistence', error)
    }
    return promise
  }

  async saveNow(): Promise<SaveResult> {
    const session = this.session
    if (!session || this.yDoc.readOnly) return 'error'
    if (!this.connected) return 'offline'

    this.inspect()
    if (this.yDoc.readOnly) return 'error'

    while (this.session === session && this.connected) {
      const uploading = this.flushPending(session)
      const result = await this.requestFlush()
      if (result !== 'synced') return result

      const uploaded = await uploading
      if (this.session !== session || !this.connected) return 'offline'
      if (!uploaded || this.yDoc.readOnly || this.status === 'error') return 'error'

      // A newer flush may have already completed while assets were uploading.
      if (this.documentStatus === 'synced')
        return this.status === 'synced' ? 'synced' : 'error'
    }

    return 'offline'
  }

  private async flushPending(session: CloudSession) {
    try {
      await this.assets.flushPending(session.fileId, this.storage)
      return true
    } catch (error) {
      console.error('Failed to upload pending images', error)
      return false
    }
  }

  private disconnect() {
    const connection = this.connection
    this.flush?.finish('offline')
    this.connection = undefined
    this.connected = false
    connection?.destroy()
  }

  close() {
    if (!this.session) return

    this.session = undefined
    this.setAccess()
    window.removeEventListener('online', this.reauthorize)
    this.unsubscribe?.()
    this.unsubscribe = undefined
    this.finishOpening?.(false)
    this.finishOpening = undefined
    this.disconnect()
  }
}
