import { Service, inject } from '@gitborlando/di-service'
import { DocIndex } from 'src/editor/doc/doc-index'
import { LayerNodeTree } from 'src/editor/projection/layer-tree'
import { RenderPipeline } from 'src/editor/render/pipeline'
import { RenderSurface } from 'src/editor/render/surface'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageEvent } from 'src/editor/stage/event'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc, type DocumentChange } from 'src/editor/y-adapter/y-doc'

export class EditorProjection extends Service {
  private detachDoc?: () => void
  private canvasReady = false

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly docIndex = inject(DocIndex),
    private readonly select = inject(Select),
    private readonly renderTree = inject(RenderTree),
    private readonly renderSurface = inject(RenderSurface),
    private readonly renderPipeline = inject(RenderPipeline),
    private readonly layerNodeTree = inject(LayerNodeTree),
    private readonly stageEvent = inject(StageEvent),
    private readonly stageGuides = inject(StageGuides),
    private readonly stageViewport = inject(StageViewport),
    private readonly stageTextEditor = inject(StageTextEditor),
    private readonly stagePen = inject(StagePen),
  ) {
    super()
    this.effect(() => {
      this.detachDoc?.()
      this.canvasReady = false
    })
  }

  bindDoc() {
    this.detachDoc?.()
    this.detachDoc = this.yDoc.attachProjection(this.applyChange)
  }

  onCanvasInited() {
    this.canvasReady = true
    this.showPage()
  }

  resetForNewDoc() {
    this.layerNodeTree.reset()
    this.stageEvent.pruneMissing(() => false)
    this.stageTextEditor.cancel()
    this.stagePen.cancelIfMissing(() => false)
    this.stageGuides.clearMoveGuides()
    this.showPage()
  }

  showPage() {
    if (this.canvasReady) this.renderSurface.clearSurface()
    this.renderTree.pageFirstRender()
    if (!this.canvasReady) return

    this.renderPipeline.requestFullRender()
    this.renderPipeline.requestRenderTopCanvas()
  }

  private applyChange = (change: DocumentChange) => {
    this.layerNodeTree.applyStructure(change.structure)
    const isValid = (id: string) =>
      this.docIndex.isInPage(id, this.select.selectPageId)
    const pageChanged = this.select.pruneMissing(isValid)
    this.stageEvent.pruneMissing(isValid)
    this.stageTextEditor.cancelIfMissing(isValid)
    this.stagePen.cancelIfMissing(isValid)

    if (pageChanged) {
      this.stageGuides.clearMoveGuides()
      this.stageViewport.switchToPage(this.select.selectPageId, { animate: false })
    }

    // Undo may already have restored a different valid page before delivery.
    if (
      change.structure.reset ||
      pageChanged ||
      (this.renderTree.pageId !== undefined &&
        this.renderTree.pageId !== this.select.selectPageId)
    ) {
      this.showPage()
      return
    }

    if (this.renderTree.applyChange(change) && this.canvasReady)
      this.renderPipeline.requestRenderTopCanvas()
  }
}
