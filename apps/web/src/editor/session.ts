import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { Disposer } from '@gitborlando/toolkit/disposer'
import { ApiError } from 'src/global/api/client'
import { FileAction } from 'src/global/file'
import type { CollabConnection } from 'src/global/api/collab'
import { action, computed, makeObservable, observable } from 'mobx'
import { Undo } from 'src/editor/action/undo'
import { ViewportAction } from 'src/editor/action/viewport'
import { DocGuards } from '@sigma/doc-core'
import { DocExporter } from 'src/editor/io/exporter'
import { EditorProjection } from 'src/editor/projection/sync'
import { RenderPipeline } from 'src/editor/render/pipeline'
import { RenderSurface } from 'src/editor/render/surface'
import { TopOverlay } from 'src/editor/render/top-overlay'
import { Select } from 'src/editor/select'
import { StageCursor } from 'src/editor/stage/cursor'
import { StageEvent } from 'src/editor/stage/event'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StageInteract } from 'src/editor/stage/interact/interact'
import { StageMove } from 'src/editor/stage/interact/move'
import { StageTransformer } from 'src/editor/stage/transformer'
import { StageViewport } from 'src/editor/stage/viewport'
import { YAware } from 'src/editor/y-adapter/y-aware'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { YSync } from 'src/editor/y-adapter/y-sync'
import { t } from 'src/shared/i18n'

export type SessionMode = 'cloud' | 'draft' | 'ephemeral'
export type SessionLoadState = 'idle' | 'loading' | 'ready' | 'error'
export type SessionSaveState =
  | 'ephemeral'
  | 'local-saved'
  | 'cloud-pending'
  | 'cloud-syncing'
  | 'cloud-synced'
  | 'cloud-error'
  | 'read-only'

export class Session extends Service {
  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly ySync = inject(YSync),
    private readonly yAware = inject(YAware),
    private readonly undo = inject(Undo),
    private readonly select = inject(Select),
    private readonly renderSurface = inject(RenderSurface),
    private readonly renderPipeline = inject(RenderPipeline),
    private readonly topOverlay = inject(TopOverlay),
    private readonly stageInteract = inject(StageInteract),
    private readonly stageEvent = inject(StageEvent),
    private readonly stageCursor = inject(StageCursor),
    private readonly stageGuides = inject(StageGuides),
    private readonly stageTransformer = inject(StageTransformer),
    private readonly stageMove = inject(StageMove),
    private readonly stageViewport = inject(StageViewport),
    private readonly editorProjection = inject(EditorProjection),
    private readonly docExporter = inject(DocExporter),
    private readonly viewportAction = inject(ViewportAction),
    private readonly fileAction = inject(FileAction),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(this.docScope.dispose, () => {
      this.disposed = true
    })
  }

  sessionId = ''
  @observable mode: SessionMode = 'ephemeral'
  @observable loadState: SessionLoadState = 'idle'
  @observable loadError = ''
  private readonly docScope = new Disposer()
  private disposed = false
  private draftSeed?: () => S.Doc
  private persistenceKey?: string
  private canvasReady = false
  private cover?: { seq: number; pageId: string; saving: Promise<void> }
  private coverDirty = false
  private draftCloudTargetId?: string
  private draftEditVersion = 0
  private draftSnapshot?: { doc: S.Doc; version: number }

  @computed get canUploadAssets() {
    return this.mode === 'cloud' && !this.yDoc.readOnly
  }

  @computed get saveState(): SessionSaveState {
    if (this.yDoc.readOnly) return 'read-only'
    if (this.mode === 'ephemeral') return 'ephemeral'
    if (this.mode === 'draft') return 'local-saved'

    return `cloud-${this.ySync.status}`
  }

  @action private beginOpen(mode: SessionMode) {
    this.docScope.dispose()
    this.cover = undefined
    this.coverDirty = false
    this.draftCloudTargetId = undefined
    this.draftSnapshot = undefined
    this.draftEditVersion = 0
    this.mode = mode
    this.loadState = 'loading'
    this.loadError = ''
  }

  openEphemeralDoc(id: string, doc: S.Doc) {
    this.beginOpen('ephemeral')
    this.yDoc.create(doc)
    return this.finishOpen(id)
  }

  async openLocalDraft(id: string, createSeed: () => S.Doc) {
    this.beginOpen('draft')
    try {
      this.draftSeed = createSeed
      this.persistenceKey = `draft:${id}`
      await this.yDoc.open(this.persistenceKey, {
        persist: true,
        seed: createSeed(),
      })
      if (!this.disposed) return this.finishOpen(id)
    } catch (error) {
      return this.failOpen(error)
    }
  }

  async resetDraft() {
    if (this.mode !== 'draft' || !this.draftSeed || !this.persistenceKey) return
    if (this.loadState !== 'ready') return

    this.beginOpen('draft')
    try {
      await this.yDoc.clearPersistence()
      if (this.disposed) return
      await this.yDoc.open(this.persistenceKey, {
        persist: true,
        seed: this.draftSeed(),
      })
      if (this.disposed) return
      this.finishOpen(this.sessionId)
      if (!this.canvasReady) return

      this.stageViewport.switchToPage(this.select.selectPageId, { animate: false })
      this.editorProjection.resetForNewDoc()
      this.stageInteract.setInteraction('select')
      if (this.sessionId.startsWith('template:')) this.viewportAction.zoomToFitAll()
    } catch (error) {
      this.failOpen(error)
    }
  }

  async promoteDraftToCloud() {
    if (this.mode !== 'draft' || this.loadState !== 'ready')
      throw new Error('Draft unavailable')

    const startVersion = this.draftEditVersion
    const targetFileId = (this.draftCloudTargetId ??= crypto.randomUUID())
    const snapshot = (this.draftSnapshot ??= {
      doc: this.yDoc.doc,
      version: startVersion,
    })

    // An idempotent create returns the original snapshot even after a retry.
    const { id } = await this.fileAction.promoteDraftToCloud(
      snapshot.doc,
      targetFileId,
    )
    const changed =
      this.disposed ||
      id !== this.draftCloudTargetId ||
      this.draftEditVersion !== startVersion ||
      snapshot.version !== startVersion
    return { id, changed }
  }

  async reloadCloudFromServer() {
    if (this.mode !== 'cloud' || this.loadState !== 'ready') return
    if (
      this.yDoc.readOnlyReason !== 'corrupted' &&
      this.yDoc.integrityReport?.status !== 'corrupted'
    )
      return

    this.beginOpen('cloud')
    try {
      await this.yDoc.clearPersistence()
      if (!this.disposed) await this.openCloudFile(this.sessionId)
    } catch (error) {
      if (!this.disposed) this.failOpen(error)
    }
  }

  async openCloudFile(id: string) {
    this.beginOpen('cloud')
    try {
      this.docScope.register(this.ySync.close)
      const loaded = await this.ySync.setup(
        id,
        this.connectAwareness,
        () => {
          this.coverDirty = true
        },
        () => void this.openCloudFile(id),
      )
      if (this.disposed) return
      if (!loaded) return this.failOpen()

      return this.finishCloudOpen(id)
    } catch (error) {
      if (!this.disposed) this.failOpen(error)
    }
  }

  private finishCloudOpen(id: string) {
    window.addEventListener('pagehide', this.saveDirtyCover)
    this.docScope.register(
      this.yAware.onObservedViewChange(this.viewportAction.applyObservedView),
      () => window.removeEventListener('pagehide', this.saveDirtyCover),
    )

    const doc = this.finishOpen(id)
    if (!this.canvasReady) return doc

    this.stageViewport.switchToPage(this.select.selectPageId, { animate: false })
    this.editorProjection.resetForNewDoc()
    return doc
  }

  private connectAwareness({ awareness }: CollabConnection) {
    if (awareness) this.yAware.init({ clientId: awareness.clientID, awareness })
  }

  @action private failOpen(error?: unknown): undefined {
    if (error) console.error('Failed to open document', error)
    this.docScope.dispose()
    const messages: Record<number, string> = {
      401: 'file login required',
      403: 'file access denied',
      404: 'file not found',
      410: 'file deleted',
    }
    const key = error instanceof ApiError ? messages[error.status] : undefined
    this.loadError = t(key ?? 'file load failed')
    this.loadState = 'error'
    return undefined
  }

  @action private finishOpen(id: string) {
    if (!this.yDoc.integrityReport)
      this.yDoc.checkIntegrity({ allowRepair: this.mode !== 'cloud' })

    const pageId = this.firstPageId()
    if (pageId) this.select.selectPage(pageId)
    this.undo.setup()

    this.sessionId = id
    if (this.mode === 'draft') {
      this.docScope.register(
        this.yDoc.onUpdate((_update, origin) => {
          if (origin !== this.yDoc.persistence) this.draftEditVersion++
        }),
      )
    }

    this.editorProjection.bindDoc()
    this.loadState = 'ready'
    return this.yDoc.doc
  }

  private firstPageId() {
    const { meta, graphs } = this.yDoc.doc
    if (!graphs || Array.isArray(graphs)) return

    const isPage = (id: string) =>
      !!id && graphs[id]?.id === id && DocGuards.isPage(graphs[id])
    const listed = Array.isArray(meta?.pageIds)
      ? meta.pageIds.find(isPage)
      : undefined

    return listed ?? Object.keys(graphs).find(isPage)
  }

  async saveCurrentFile() {
    if (!this.canvasReady || this.mode !== 'cloud' || this.yDoc.saveBlocked) return

    const doc = this.yDoc.yDoc
    const result = await this.ySync.saveNow()
    if (result === 'synced' && doc === this.yDoc.yDoc && !this.disposed)
      await this.saveCover()

    return result
  }

  override dispose() {
    this.saveDirtyCover()
    super.dispose()
  }

  private saveDirtyCover() {
    if (this.coverDirty) void this.saveCover()
  }

  private saveCover() {
    if (!this.canvasReady || this.loadState !== 'ready' || !this.canUploadAssets)
      return

    const seq = this.ySync.lastSeq
    const pageId = this.select.selectPageId
    if (!this.coverDirty && this.cover?.seq === seq && this.cover.pageId === pageId)
      return this.cover.saving

    this.coverDirty = false
    const saving = this.docExporter
      .saveThumbnail(this.sessionId, seq)
      .catch((error) => {
        console.warn('Failed to save file thumbnail', error)
        if (this.cover?.saving === saving) {
          this.cover = undefined
          this.coverDirty = true
        }
      })
    this.cover = { seq, pageId, saving }
    return saving
  }

  onCanvasInited() {
    this.renderSurface.onCanvasInited()
    this.renderPipeline.onCanvasInited()
    this.topOverlay.onCanvasInited()

    this.stageEvent.onCanvasInited()
    this.stageInteract.onInteract()
    this.stageCursor.setCursor('select')

    if (this.select.selectPageId)
      this.stageViewport.switchToPage(this.select.selectPageId, { animate: false })
    this.editorProjection.onCanvasInited()
    this.canvasReady = true

    if (this.sessionId.startsWith('template:')) this.viewportAction.zoomToFitAll()
    this.stageGuides.onCanvasInited(() => {
      const { isMoving, isResizing, isRotating } = this.stageTransformer
      return isMoving || isResizing || isRotating || this.stageMove.isMoving
    })
  }
}
