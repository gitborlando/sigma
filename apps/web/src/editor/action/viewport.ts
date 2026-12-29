import autoBind from 'auto-bind'
import { runInAction } from 'mobx'
import { AABB, XY } from '@gitborlando/geo'
import { PageAction } from 'src/editor/action/page'
import { SelectAction } from 'src/editor/action/select'
import { DocGuards } from 'src/editor/doc/guards'
import { Matrix } from 'src/editor/geometry'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageViewport } from 'src/editor/stage/viewport'
import { YAware, type ObservedView } from 'src/editor/y-adapter/y-aware'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { Service, inject } from '@gitborlando/di-service'

export class ViewportAction extends Service {
  constructor(
    private readonly stageViewport = inject(StageViewport),
    private readonly select = inject(Select),
    private readonly renderTree = inject(RenderTree),
    private readonly yAware = inject(YAware),
    private readonly pageAction = inject(PageAction),
    private readonly selectAction = inject(SelectAction),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(this)
  }

  followClient(clientId: number | string) {
    const id = Number(clientId)
    if (this.yAware.observingClientId === id) {
      this.yAware.setObservingClient()
      this.stageViewport.cancelAnimation()
      return
    }
    if (!this.yAware.others[id]) return

    this.yAware.setObservingClient(id)
    const view = this.yAware.getObservedView()
    if (view) this.applyObservedView(view)
  }

  applyObservedView({ pageId, matrix }: ObservedView) {
    const page = this.yDoc.doc.graphs[pageId]
    if (!pageId || !DocGuards.isPage(page) || page.id !== pageId) return
    const { a, b, c, d, tx, ty } = matrix
    if (a <= 0 || ![a, b, c, d, tx, ty].every(Number.isFinite)) return

    if (pageId !== this.select.selectPageId)
      this.pageAction.switchPage(pageId, {
        trackUndo: false,
        animateViewport: false,
      })
    this.stageViewport.animateTo(Matrix.of(matrix))
  }

  zoomToFitAll() {
    this.zoomToFit(this.renderTree.sceneElems.map((elem) => elem.aabb))
  }

  zoomToFitSelection() {
    this.zoomToFit(
      this.select.selectIds.map((id) => this.renderTree.findElem(id).aabb),
    )
  }

  focusNode(nodeId: ID) {
    this.selectAction.onPanelSelect(nodeId)
    this.zoomToNode(nodeId)
  }

  zoomToNode(nodeId: ID) {
    const bounds = this.renderTree.findElem(nodeId)?.aabb
    if (bounds) this.zoomToFit([bounds])
  }

  zoomToFit(aabbList: AABB[], { animate = true } = {}) {
    if (!aabbList.length) return

    const { bound } = this.stageViewport
    const bounds = AABB.merge(aabbList)
    const rect = AABB.rect(bounds)
    const padding = Math.max(rect.width, rect.height) / 10
    const zoom = this.stageViewport.limitZoom(
      Math.min(
        bound.width / (rect.width + 2 * padding),
        bound.height / (rect.height + 2 * padding),
      ),
    )
    const rectCenter = XY.center(rect).plus(rect)
    const offset = XY.center(bound).minus(rectCenter.multiplyNum(zoom))
    const endMatrix = new Matrix(zoom, 0, 0, zoom, offset.x, offset.y)

    if (animate) return this.stageViewport.animateTo(endMatrix)
    runInAction(() => {
      this.stageViewport.cancelAnimation()
      this.stageViewport.sceneMatrix = endMatrix
    })
  }
}
