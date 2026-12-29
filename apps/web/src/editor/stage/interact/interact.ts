import { XY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { makeObservable, observable, reaction } from 'mobx'
import { match, NoopFunc } from '@gitborlando/utils'
import { listen } from '@gitborlando/utils/browser'
import { Service, inject } from '@gitborlando/di-service'
import { StageCreate } from 'src/editor/stage/interact/create'
import { StageMove } from 'src/editor/stage/interact/move'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageSelect } from 'src/editor/stage/interact/select'
import { Select } from 'src/editor/select'
import { StageEvent } from 'src/editor/stage/event'

export type IStageInteraction = 'select' | 'move' | 'create' | 'pen'

export class StageInteract extends Service {
  @observable interaction: IStageInteraction = 'select'
  private offInteract?: NoopFunc
  private previousInteraction?: IStageInteraction
  private spacePressed = false

  constructor(
    private readonly stageSelect = inject(StageSelect),
    private readonly stageMove = inject(StageMove),
    private readonly stageCreate = inject(StageCreate),
    private readonly stagePen = inject(StagePen),
    private readonly stageEvent = inject(StageEvent),
    private readonly select = inject(Select),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(this.onFinishCreate())
    this.effect(
      this.stagePen.finishDrawing$.hook(() => (this.interaction = 'select')),
    )
  }

  onInteract() {
    const dispose = reaction(() => this.interaction, this.switchTool, {
      fireImmediately: true,
    })
    this.effect(
      dispose,
      () => this.offInteract?.(),
      listen('keydown', this.onSpaceDown),
      listen('keyup', (event) => {
        if (event.code === 'Space') this.releaseSpace()
      }),
      listen('blur', this.releaseSpace),
      reaction(() => this.stageMove.isMoving, this.restoreInteraction),
    )
  }

  private switchTool(interaction: IStageInteraction) {
    this.offInteract?.()
    if (
      interaction !== 'pen' &&
      !(interaction === 'move' && this.previousInteraction)
    ) {
      this.previousInteraction = undefined
      this.stagePen.leaveTool()
    }

    this.offInteract = match(interaction, {
      select: () => this.stageSelect.startInteract(),
      move: () => this.stageMove.startInteract(),
      create: () => this.stageCreate.startInteract(),
      pen: () => this.stagePen.startDrawing(this.findDrawParent),
    })
  }

  private findDrawParent(event: MouseEvent) {
    const frame = this.stageEvent
      .hitsAt(XY.client(event))
      .map((elem) => elem.node)
      .find((node) => node?.variant === 'frame')
    return frame ?? this.select.getSelectedPage()
  }

  private onSpaceDown(event: KeyboardEvent) {
    if (event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey)
      return

    const focused = document.activeElement
    if (
      focused instanceof HTMLElement &&
      (focused.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(focused.tagName))
    )
      return

    event.preventDefault()
    if (event.repeat) return

    this.spacePressed = true
    if (this.interaction === 'move') return

    this.previousInteraction = this.interaction
    this.interaction = 'move'
  }

  private releaseSpace() {
    this.spacePressed = false
    this.restoreInteraction()
  }

  private restoreInteraction() {
    if (this.spacePressed || this.stageMove.isMoving || !this.previousInteraction)
      return

    if (this.interaction === 'move') this.interaction = this.previousInteraction
    this.previousInteraction = undefined
  }

  private onFinishCreate() {
    return this.stageCreate.finishCreate$.hook(() => {
      this.interaction = 'select'
    })
  }
}
