import autoBind from 'auto-bind'
import { Service } from '@gitborlando/di-service'
import { jsonFy, jsonParse } from '@gitborlando/utils'
import { isPlainObject } from 'es-toolkit'
import { makeObservable, observable, reaction } from 'mobx'

const initSetting = () => ({
  autosave: true,
  showFPS: true,
  devMode: import.meta.env.DEV,
  ignoreUnVisible: true,
  needSliceRender: true,
  showDirtyRect: false,
  fullRender: false,
  snapToGrid: false,
  dev: { logUndoRedoInfo: false },
})

export class Setting extends Service {
  @observable values = initSetting()

  constructor() {
    super()
    autoBind(makeObservable(this))
    this.loadSetting()
    this.effect(this.autoSaveSetting())
  }

  private loadSetting() {
    const applySaved = (values: Record<string, unknown>, saved: unknown) => {
      if (!isPlainObject(saved)) return

      for (const [key, current] of Object.entries(values)) {
        const stored = saved[key]
        if (isPlainObject(current)) applySaved(current, stored)
        else if (typeof stored === typeof current) values[key] = stored
      }
    }

    applySaved(
      this.values,
      jsonParse(localStorage.getItem('editor.setting') || '{}'),
    )
  }

  private autoSaveSetting() {
    return reaction(
      () => jsonFy(this.values),
      (json) => localStorage.setItem('editor.setting', json || '{}'),
    )
  }
}
