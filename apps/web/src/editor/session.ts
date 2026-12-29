import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { listen } from '@gitborlando/utils/browser'
import { DocExporter } from 'src/editor/action/exporter'
import { ImageImport } from 'src/editor/action/image-import'
import { Undo } from 'src/editor/action/undo'
import { ViewportAction } from 'src/editor/action/viewport'
import { DocGuards } from 'src/editor/doc/guards'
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
    private readonly imageImport = inject(ImageImport),
    private readonly docExporter = inject(DocExporter),
    private readonly viewportAction = inject(ViewportAction),
  ) {
    super()
    autoBind(this)
  }

  sessionId = ''
  private localOnly = true
  private canvasReady = false
  private coverDirty = false

  openLocalDoc(id: string, doc: S.Doc) {
    if (id === this.sessionId) return

    this.yDoc.create(doc)
    return this.finishOpen(id, true)
  }

  async openCloudFile(id: string) {
    if (id === this.sessionId) return

    await this.yDoc.open(id)
    await this.ySync.setup(id)
    this.yAware.init({
      clientId: this.yDoc.yDoc.clientID,
      awareness: this.ySync.awareness,
    })
    this.effect(
      this.yAware.onObservedViewChange(this.viewportAction.applyObservedView),
    )
    return this.finishOpen(id, false)
  }

  private finishOpen(id: string, localOnly: boolean) {
    if (!this.yDoc.integrityReport) this.yDoc.checkIntegrity()

    const pageId = this.firstPageId()
    if (pageId) this.select.selectPage(pageId)
    this.undo.setup()

    this.sessionId = id
    this.localOnly = localOnly

    this.editorProjection.bindDoc()
    const doc = this.yDoc.yDoc
    doc.on('update', this.markCoverDirty)
    this.effect(
      () => doc.off('update', this.markCoverDirty),
      this.ySync.saved$.hook((fileId) => {
        if (fileId === this.sessionId && this.canvasReady) void this.saveCover()
      }),
      this.yDoc.beforeDestroy$.hook(this.closeCover),
      listen('pagehide', this.closeCoverIfDirty),
      this.closeCover,
    )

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
    if (!this.canvasReady || this.yDoc.saveBlocked) return

    await Promise.all([
      this.localOnly ? undefined : this.ySync.saveNow(),
      this.saveCover(),
    ])
  }

  private markCoverDirty() {
    this.coverDirty = true
  }

  private saveCover() {
    if (this.yDoc.saveBlocked) return

    this.coverDirty = false
    return this.docExporter.saveThumbnail(this.sessionId)
  }

  private closeCoverIfDirty() {
    if (this.canvasReady && this.coverDirty) void this.saveCover()
  }

  private closeCover() {
    this.closeCoverIfDirty()
    this.canvasReady = false
  }

  onCanvasInited() {
    this.imageImport.onCanvasInited(this.localOnly)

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
