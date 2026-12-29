import autoBind from 'auto-bind'
import { runInAction } from 'mobx'
import { AABB, XY } from '@gitborlando/geo'
import { Matrix } from 'src/editor/geometry'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageViewport } from 'src/editor/stage/viewport'
import { Service, inject } from '@gitborlando/di-service'

export class ViewportAction extends Service {
  constructor(
    private readonly stageViewport = inject(StageViewport),
    private readonly select = inject(Select),
    private readonly renderTree = inject(RenderTree),
  ) {
    super()
    autoBind(this)
  }

  zoomToFitAll() {
    this.zoomToFit(this.renderTree.sceneElems.map((elem) => elem.aabb))
  }

  zoomToFitSelection() {
    this.zoomToFit(
      this.select.selectIds.map((id) => this.renderTree.findElem(id).aabb),
    )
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
