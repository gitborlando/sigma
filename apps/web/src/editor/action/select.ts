import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import hotkeys from 'hotkeys-js'
import { Undo } from 'src/editor/action/undo'
import { Select, type Selection } from 'src/editor/select'
import { Service, inject } from '@gitborlando/di-service'

export class SelectAction extends Service {
  constructor(
    private readonly select = inject(Select),
    private readonly undo = inject(Undo),
  ) {
    super()
    autoBind(this)
  }

  clearSelect(trackMsg?: string) {
    if (hotkeys.shift || Object.keys(this.select.selection).length === 0) return

    this.select.clearSelect()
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
    this.select.replaceSelection(selection)
  }

  private singleSelect(id: ID, trackMsg?: string) {
    if (this.select.selection[id]) return

    if (hotkeys.shift) this.select.appendSelection({ [id]: true })
    else this.select.replaceSelection({ [id]: true })

    if (trackMsg) this.undo.track('client', trackMsg)
  }
}
