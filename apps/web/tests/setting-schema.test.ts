import { describe, expect, it } from 'vitest'
import { parseSettingValues, settingSchema } from 'src/editor/setting-schema'

describe('editor settings', () => {
  it('derives defaults without storing the external language preference', () => {
    expect(parseSettingValues()).toEqual({
      autosave: true,
      snapToGrid: false,
      devMode: import.meta.env.DEV,
      showFPS: false,
      fullRender: false,
      showDirtyRect: false,
      ignoreUnVisible: true,
      needSliceRender: true,
      dev: { logUndoRedoInfo: false },
    })
  })

  it('recovers invalid fields independently and retains valid preferences', () => {
    expect(
      parseSettingValues({
        autosave: false,
        snapToGrid: true,
        showFPS: 'true',
        needSliceRender: 0,
        dev: { logUndoRedoInfo: true },
        language: 'en',
      }),
    ).toEqual({
      ...parseSettingValues(),
      autosave: false,
      snapToGrid: true,
      dev: { logUndoRedoInfo: true },
    })
    expect(parseSettingValues({ dev: null, showFPS: true })).toEqual({
      ...parseSettingValues(),
      showFPS: true,
    })
    expect(parseSettingValues('invalid')).toEqual(parseSettingValues())
  })

  it('only shows engine controls in developer mode', () => {
    const visible = (devMode: boolean) => {
      const values = parseSettingValues({ devMode })
      return settingSchema
        .filter(
          (field) =>
            field.group === 'developer' && (!field.when || field.when(values)),
        )
        .map((field) => field.key)
    }
    expect(visible(false)).toEqual(['devMode'])
    expect(visible(true)).toEqual([
      'devMode',
      'showFPS',
      'fullRender',
      'showDirtyRect',
      'ignoreUnVisible',
      'needSliceRender',
    ])
  })
})
