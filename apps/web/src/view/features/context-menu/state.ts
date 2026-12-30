import { action, makeObservable, observable } from 'mobx'
import { listen } from '@gitborlando/utils/browser'
import type { MouseEvent } from 'react'
import type { MenuItem } from 'src/view/component/control/menu'

export class ContextMenuState {
  @observable isOpen = false
  @observable openSeq = 0
  @observable.ref anchor = { x: 0, y: 0 }
  @observable.ref menus: MenuItem[][] = []
  @observable.ref context: unknown = {}

  constructor() {
    makeObservable(this)
  }

  @action open(event: MouseEvent) {
    event.preventDefault()
    this.anchor = { x: event.clientX, y: event.clientY }
    this.openSeq++
    this.isOpen = true
  }

  @action.bound close() {
    this.isOpen = false
    this.menus = []
    this.context = {}
  }

  mount() {
    return listen('popstate', this.close)
  }
}
