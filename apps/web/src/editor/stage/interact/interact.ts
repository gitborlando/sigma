import { XY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { action, makeObservable, observable } from 'mobx'
import { match, NoopFunc } from '@gitborlando/utils'
import { listen } from '@gitborlando/utils/browser'
import { Service, inject } from '@gitborlando/di-service'
import { NodeAction } from 'src/editor/action/node'
import { StageCreate, type IStageCreateType } from 'src/editor/stage/interact/create'
import { StageMove } from 'src/editor/stage/interact/move'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageSelect } from 'src/editor/stage/interact/select'
import { Select } from 'src/editor/select'
import { StageEvent } from 'src/editor/stage/event'
import { YDoc } from 'src/editor/y-adapter/y-doc'

export type IStageInteraction = 'select' | 'move' | 'create' | 'pen'

export class StageInteract extends Service {
  @observable private currentInteraction: IStageInteraction = 'select'
  private active = false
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
    private readonly nodeAction = inject(NodeAction),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  get interaction() {
    return this.currentInteraction
  }

  @action setInteraction(interaction: IStageInteraction) {
    if (this.yDoc.readOnly && (interaction === 'create' || interaction === 'pen'))
      return
    if (interaction === this.interaction && !this.previousInteraction) return

    this.previousInteraction = undefined
    this.switchTool(interaction)
  }

  @action startCreate(type: IStageCreateType) {
    if (this.yDoc.readOnly) return

    this.stageCreate.setCreateType(type)
    this.setInteraction('create')
  }

  onInteract() {
    this.active = true
    this.startTool()
    this.effect(
      () => {
        this.active = false
        this.offInteract?.()
        this.offInteract = undefined
      },
      listen('keydown', this.onSpaceDown),
      listen('keyup', (event) => {
        if (event.code === 'Space') this.releaseSpace()
      }),
      listen('blur', this.releaseSpace),
    )
  }

  @action private switchTool(
    interaction: IStageInteraction,
    { preservePen = false } = {},
  ) {
    if (!preservePen) {
      this.nodeAction.commitTextEdit()
      this.stagePen.leaveTool()
    }
    if (interaction === this.interaction) return

    this.offInteract?.()
    this.offInteract = undefined
    this.currentInteraction = interaction
    if (this.active) this.startTool()
  }

  private startTool() {
    const finish = () => this.setInteraction('select')
    this.offInteract = match(this.interaction, {
      select: () => this.stageSelect.startInteract(),
      move: () => this.stageMove.startInteract(this.restoreInteraction),
      create: () => this.stageCreate.startInteract(finish),
      pen: () => this.stagePen.startDrawing(this.findDrawParent, finish),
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
    this.switchTool('move', { preservePen: true })
  }

  private releaseSpace() {
    this.spacePressed = false
    this.restoreInteraction()
  }

  private restoreInteraction() {
    if (this.spacePressed || this.stageMove.isMoving || !this.previousInteraction)
      return

    const previous = this.previousInteraction
    this.previousInteraction = undefined
    if (this.yDoc.readOnly && (previous === 'create' || previous === 'pen')) {
      this.switchTool('select')
      return
    }
    this.switchTool(previous, { preservePen: true })
  }
}
