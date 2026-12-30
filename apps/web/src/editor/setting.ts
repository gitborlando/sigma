import autoBind from 'auto-bind'
import { Service } from '@gitborlando/di-service'
import { jsonFy, jsonParse } from '@gitborlando/utils'
import { parseSettingValues } from 'src/editor/setting-schema'
import { makeObservable, observable, reaction } from 'mobx'

export class Setting extends Service {
  @observable values = parseSettingValues(
    jsonParse(localStorage.getItem('editor.setting') || '{}'),
  )

  constructor() {
    super()
    autoBind(makeObservable(this))
    this.effect(this.autoSaveSetting())
  }

  private autoSaveSetting() {
    return reaction(
      () => jsonFy(this.values),
      (json) => localStorage.setItem('editor.setting', json || '{}'),
    )
  }
}
