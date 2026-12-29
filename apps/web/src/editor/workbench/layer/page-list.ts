import autoBind from 'auto-bind'
import { autorun, makeObservable, observable } from 'mobx'
import { Service } from '@gitborlando/di-service'

export class LayerPageList extends Service {
  @observable panelHeight = 200
  @observable isCollapsed = false

  constructor() {
    super()
    autoBind(makeObservable(this))
    this.effect(
      autorun(() => {
        this.panelHeight = this.isCollapsed ? 32 : 200
      }),
    )
  }
}
