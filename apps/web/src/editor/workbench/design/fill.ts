import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { inject } from '@gitborlando/di-service'
import { DocCreator } from 'src/editor/doc/creator'
import { COLOR } from 'src/shared/color'
import { Undo } from 'src/editor/action/undo'
import { DesignEffect } from 'src/editor/workbench/design/effect'

export class DesignFill extends DesignEffect<'fills'> {
  get fills() {
    return this.value
  }

  constructor(
    private readonly docCreator = inject(DocCreator),
    private readonly undo = inject(Undo),
  ) {
    super('fills', () => [docCreator.fillColor()])
    autoBind(this)
  }

  newFill() {
    return this.docCreator.fillColor(COLOR.gray, this.fills?.length ? 0.25 : 1)
  }

  addFill() {
    this.updateValue((fills) => {
      if (!this.fills) return
      void fills.push(this.newFill())
    })
    this.undo.track('state', t('add fill'))
  }

  deleteFill(index: number) {
    this.updateValue((fills) => void fills.splice(index, 1))
    this.undo.track('state', t('delete fill'))
  }

  setFill<T extends S.Fill>(index: number, setter: (fill: T) => T | void) {
    this.updateValue((fills) => {
      if (!fills[index]) return

      const result = setter(fills[index] as T)
      if (result) fills[index] = result
    })
  }
}
