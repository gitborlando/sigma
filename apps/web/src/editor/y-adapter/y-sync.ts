import { inject, Service } from '@gitborlando/di-service'
import autoBind from 'auto-bind'
import { action, makeObservable, observable } from 'mobx'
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
type CloudSession = {
  fileId: string
  account: string
  onConnected: (connection: CollabConnection) => void
  onSaved: (seq: number) => Promise<void> | undefined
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
  @observable status: SyncStatus = 'syncing'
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
    promise: Promise<void>
    finish: () => void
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

  @action private setStatus(status: SyncStatus) {
    this.status = status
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
    onSaved: CloudSession['onSaved'],
  ) {
    this.close()
    this.setStatus('syncing')
    const session = {
      fileId,
      onConnected,
      onSaved,
      account: this.authAPI.getCachedUser()?.id ?? 'guest',
    }
    this.session = session
    let role: FileRole | undefined
    try {
      const user = await this.authAPI.getUser()
      if (this.session !== session) return false
      session.account = user?.id ?? 'guest'
      const file = await this.fileAPI.getFile(fileId)
      if (this.session !== session) return false
      role = file.role
      this.setAccess(role, file.visibility)
    } catch (error) {
      if (!(error instanceof NetworkError)) throw error
    }
    if (this.session !== session) return false
    await this.yDoc.open(`cloud:${session.account}:${fileId}`)
    if (this.session !== session) return false
    return this.openCache(session, role)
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
    const connection = this.collabAPI.connect({
      fileId: session.fileId,
      document: this.yDoc.yDoc,
      readOnly: this.yDoc.readOnly,
      onReadOnly: () => {
        if (this.connection === connection && !this.yDoc.readOnly)
          this.yDoc.setReadOnlyReason('permission')
      },
      onClose: (code) => {
        if (this.connection === connection) this.onClose(code)
      },
      onSynced: () => {
        if (this.connection === connection) this.onSynced(session, connection)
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
    void this.flushPending(session)
    void this.requestFlush()
  }

  private onUpdate(_update: Uint8Array, origin: unknown) {
    if (this.yDoc.readOnly) return
    if (this.connection?.isRemoteOrigin(origin)) return
    if (this.yDoc.persistence && origin === this.yDoc.persistence) return

    this.generation++
    this.setStatus('pending')
  }

  private onClose(code: number) {
    this.connected = false
    this.flush?.finish()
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
    try {
      const user = await this.authAPI.getUser()
      if ((user?.id ?? 'guest') !== session.account)
        throw new ApiError(401, 'ACCOUNT_CHANGED', 'Account changed')
      const { role, visibility } = await this.fileAPI.getFile(session.fileId)
      if (this.session !== session) return
      this.setAccess(role, visibility)
      await this.yDoc.persistence!.set('role', role)
      if (this.session !== session) return
      this.yDoc.setReadOnlyReason(role === 'viewer' ? 'permission' : null)
      this.connect(session)
    } catch (error) {
      if (this.session !== session) return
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
        flush?.finish()
      return
    }
    if (!this.connected || this.yDoc.readOnly) return
    // An unsolicited seq cannot prove which local updates the append included.
    if (!flush || flush.requestId !== ack.requestId) {
      if (!flush && this.status !== 'synced') void this.requestFlush()
      return
    }
    flush.finish()
    if (flush.generation !== this.generation) {
      this.setStatus('pending')
      void this.requestFlush()
      return
    }
    this.setStatus('synced')
    void this.session?.onSaved(ack.seq)
  }

  private requestFlush() {
    if (!this.connected || !this.connection || this.yDoc.readOnly) return
    if (this.flush) return this.flush.promise
    const requestId = crypto.randomUUID()
    let resolve!: () => void
    const promise = new Promise<void>((done) => {
      resolve = done
    })
    const finish = () => {
      clearTimeout(timeout)
      this.flush = undefined
      resolve()
    }
    const timeout = setTimeout(() => {
      this.setStatus('error')
      finish()
    }, 15000)
    this.flush = { requestId, generation: this.generation, promise, finish }
    try {
      this.connection.sendStateless(JSON.stringify({ type: 'flush', requestId }))
    } catch (error) {
      finish()
      this.setStatus('error')
      console.error('Failed to request persistence', error)
    }
    return promise
  }

  async saveNow() {
    if (!this.session || this.yDoc.readOnly) return
    this.inspect()
    if (this.yDoc.readOnly) return
    const pending = this.flushPending(this.session)
    const previous = this.flush
    if (previous && previous.generation !== this.generation) await previous.promise
    await Promise.all([pending, this.requestFlush()])
  }

  private async flushPending(session: CloudSession) {
    try {
      await this.assets.flushPending(session.fileId, this.storage)
    } catch (error) {
      console.error('Failed to upload pending images', error)
    }
  }

  private disconnect() {
    const connection = this.connection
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
    this.flush?.finish()
    this.disconnect()
  }
}
