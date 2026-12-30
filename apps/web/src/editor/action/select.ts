import autoBind from 'auto-bind'
import equal from 'fast-deep-equal'
import { t } from 'src/shared/i18n'
import hotkeys from 'hotkeys-js'
import { NodeAction } from 'src/editor/action/node'
import { Undo } from 'src/editor/action/undo'
import { Select, type Selection } from 'src/editor/select'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { Service, inject } from '@gitborlando/di-service'

export class SelectAction extends Service {
  constructor(
    private readonly select = inject(Select),
    private readonly undo = inject(Undo),
    private readonly nodeAction = inject(NodeAction),
    private readonly stageTextEditor = inject(StageTextEditor),
    private readonly stagePen = inject(StagePen),
  ) {
    super()
    autoBind(this)
  }

  clearSelect(trackMsg?: string) {
    if (hotkeys.shift || Object.keys(this.select.selection).length === 0) return

    this.replaceSelection({}, trackMsg)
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

  commitActiveEdits() {
    this.nodeAction.commitTextEdit()
    this.stagePen.commitActiveEdit()
  }

  replaceSelection(selection: Selection, trackMsg?: string) {
    this.commitEditsForSelection(selection)
    const replace = () => this.select.replaceSelection(selection)
    if (trackMsg) this.undo.runStep(trackMsg, replace, { type: 'client' })
    else replace()
  }

  private commitEditsForSelection(selection: Selection) {
    const { editingNodeId } = this.stageTextEditor
    if (
      editingNodeId &&
      (!selection[editingNodeId] || Object.keys(selection).length !== 1)
    )
      this.nodeAction.commitTextEdit()
    if (this.stagePen.editingNodeId && !equal(this.select.selection, selection))
      this.stagePen.commitEdit()
  }

  private singleSelect(id: ID, trackMsg?: string) {
    if (this.select.selection[id]) return

    const selection = hotkeys.shift
      ? { ...this.select.selection, [id]: true }
      : { [id]: true }
    this.replaceSelection(selection, trackMsg)
  }
}
