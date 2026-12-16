import { match, NoopFunc } from '@gitborlando/utils'
import { listen } from '@gitborlando/utils/browser'
import { Service, inject } from '@gitborlando/di-service'
import { StageCreate } from 'src/editor/stage/interact/create'
import { StageMove } from 'src/editor/stage/interact/move'
import { StageSelect } from 'src/editor/stage/interact/select'

export type IStageInteraction = 'select' | 'move' | 'create'

export class StageInteract extends Service {
  @observable interaction: IStageInteraction = 'select'
  private offInteract?: NoopFunc
  private previousInteraction?: IStageInteraction
  private spacePressed = false

  constructor(
    private readonly stageSelect = inject(StageSelect),
    private readonly stageMove = inject(StageMove),
    private readonly stageCreate = inject(StageCreate),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(this.onFinishCreate())
  }

  onInteract() {
    const dispose = autorun(() => {
      this.offInteract?.()
      this.offInteract = match(this.interaction, {
        select: () => this.stageSelect.startInteract(),
        move: () => this.stageMove.startInteract(),
        create: () => this.stageCreate.startInteract(),
      })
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
