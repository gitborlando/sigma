import autoBind from 'auto-bind'
import { makeObservable, observable } from 'mobx'
import { Service } from '@gitborlando/di-service'

export class LayerPageList extends Service {
  @observable private expandedHeight = 200
  @observable isCollapsed = false

  constructor() {
    super()
    autoBind(makeObservable(this))
  }

  get panelHeight() {
    return this.isCollapsed ? 32 : this.expandedHeight
  }

  set panelHeight(value: number) {
    this.expandedHeight = value
  }
}
