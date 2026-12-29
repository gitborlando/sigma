import autoBind from 'auto-bind'
import equal from 'fast-deep-equal'
import { t } from 'src/shared/i18n'
import hotkeys from 'hotkeys-js'
import { Undo } from 'src/editor/action/undo'
import { Select, type Selection } from 'src/editor/select'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { Service, inject } from '@gitborlando/di-service'

export class SelectAction extends Service {
  constructor(
    private readonly select = inject(Select),
    private readonly undo = inject(Undo),
    private readonly stageTextEditor = inject(StageTextEditor),
    private readonly stagePen = inject(StagePen),
  ) {
    super()
    autoBind(this)
  }

  clearSelect(trackMsg?: string) {
    if (hotkeys.shift || Object.keys(this.select.selection).length === 0) return

    this.replaceSelection({})
    if (trackMsg) this.undo.track('client', trackMsg)
  }

  onStageSelect(id: ID) {
    this.singleSelect(id, t('select nodes by clicking'))
  }

  onPanelSelect(id: string) {
    this.singleSelect(id, t('select nodes from panel'))
  }

  onCreateSelect(id: string) {
    this.singleSelect(id)
  }

  replaceSelection(selection: Selection) {
    const { editingNodeId } = this.stageTextEditor
    if (
      editingNodeId &&
      (!selection[editingNodeId] || Object.keys(selection).length !== 1)
    )
      this.stageTextEditor.commit()
    if (this.stagePen.editingNodeId && !equal(this.select.selection, selection))
      this.stagePen.commitEdit()

    this.select.replaceSelection(selection)
  }

  private singleSelect(id: ID, trackMsg?: string) {
    if (this.select.selection[id]) return

    if (hotkeys.shift)
      this.replaceSelection({ ...this.select.selection, [id]: true })
    else this.replaceSelection({ [id]: true })

    if (trackMsg) this.undo.track('client', trackMsg)
  }
}
