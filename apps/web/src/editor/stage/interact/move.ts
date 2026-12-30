import { XY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { Disposer } from '@gitborlando/toolkit/disposer'
import { isLeftMouse, listen } from '@gitborlando/utils/browser'
import { makeObservable, observable, runInAction } from 'mobx'
import { Matrix } from 'src/editor/geometry'
import { RenderSurface } from 'src/editor/render/surface'
import { StageCursor } from 'src/editor/stage/cursor'
import { StageEvent } from 'src/editor/stage/event'
import { StageViewport } from 'src/editor/stage/viewport'

export class StageMove extends Service {
  @observable isMoving = false
  private offDrag?: () => void
  private onMoveEnd?: () => void

  constructor(
    private readonly renderSurface = inject(RenderSurface),
    private readonly stageEvent = inject(StageEvent),
    private readonly stageCursor = inject(StageCursor),
    private readonly stageViewport = inject(StageViewport),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  startInteract(onMoveEnd?: () => void) {
    this.onMoveEnd = onMoveEnd
    const disposer = Disposer.combine(
      this.renderSurface.addEvent('mousedown', this.onMoveStage),
      this.stageEvent.disablePointEvent(false),
    )
    this.stageCursor.setCursor('hand').lock()

    return () => {
      disposer()
      this.onMoveEnd = undefined
      this.endDrag(false)
      this.stageCursor.unlock().setCursor('select', 0)
    }
  }

  private onMoveStage(event: MouseEvent) {
    if (!isLeftMouse(event) || this.isMoving) return

    let lastClient = XY.client(event)
    this.stageViewport.cancelAnimation()
    this.stageCursor.unlock().setCursor('grab').lock()
    this.offDrag = Disposer.combine(
      listen('mousemove', (moveEvent) => {
        if (!(moveEvent.buttons & 1)) return this.endDrag(true)

        const client = XY.client(moveEvent)
        const delta = XY.of(client).minus(lastClient)
        lastClient = client

        this.stageViewport.cancelAnimation()
        runInAction(() => {
          this.stageViewport.sceneMatrix = Matrix.of(
            this.stageViewport.sceneMatrix,
          ).shift(delta)
        })
      }),
      listen('mouseup', (upEvent) => {
        if (isLeftMouse(upEvent)) this.endDrag(true)
      }),
    )
    runInAction(() => (this.isMoving = true))
  }

  private endDrag(notify: boolean) {
    if (!this.offDrag) return

    this.offDrag()
    this.offDrag = undefined
    this.stageCursor.unlock().setCursor('hand').lock()
    runInAction(() => (this.isMoving = false))
    if (notify) this.onMoveEnd?.()
  }
}
