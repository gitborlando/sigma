import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { useState } from 'react'
import {
  settingGroups,
  settingSchema,
  type SettingFieldSchema,
  type SettingValues,
} from 'src/editor/setting-schema'
import { InputNum } from 'src/view/component/control/input-num'
import { Select } from 'src/view/component/control/select'
import { Switch } from 'src/view/component/control/switch'
import { Tabs } from 'src/view/component/control/tabs'
import { Text } from 'src/view/component/primitive/text'
import { classes } from 'src/view/styles/classes'
import { Settings } from 'lucide-react'
import { FieldRow } from 'src/view/component/pattern/field-row'
import { Btn } from 'src/view/component/primitive/btn'
import { EditorPanel } from 'src/view/editor/common/editor-panel'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Segments } from 'src/view/component/control/segments'
import { useEditorServices } from 'src/view/hooks/use-services'
import { getLanguage, setLanguage, t } from 'src/shared/i18n'

export const EditorHeaderSettingComp = observer(() => {
  const { setting } = useEditorServices()
  const [showSetting, setShowSetting] = useState(false)
  return (
    <>
      <Btn
        size='md'
        aria-label={t('settings')}
        icon={<Lucide icon={Settings} size={20} />}
        onClick={() => setShowSetting(!showSetting)}
      />
      <EditorPanel
        id='setting'
        show={showSetting}
        width={400}
        center
        title={t('settings')}
        onShow={setShowSetting}>
        <Tabs
          className={cls()}
          items={settingGroups.map((group) => ({
            value: group,
            label: t(`${group} settings`),
            content: (
              <div className={cls('fields')}>
                {settingSchema
                  .filter(
                    (field) =>
                      field.group === group &&
                      (!field.when || field.when(setting.values)),
                  )
                  .map((field) => (
                    <SettingField
                      key={field.key}
                      field={field}
                      values={setting.values}
                    />
                  ))}
              </div>
            ),
          }))}
        />
      </EditorPanel>
    </>
  )
})

const SettingField = observer(
  ({ field, values }: { field: SettingFieldSchema; values: SettingValues }) => {
    const label = t(field.labelKey)
    const control = () => {
      switch (field.control) {
        case 'switch':
          return (
            <Switch
              aria-label={label}
              checked={values[field.key]}
              onChange={(checked) => (values[field.key] = checked)}
            />
          )
        case 'segments':
        case 'select': {
          const Choice = field.control === 'segments' ? Segments : Select
          const { key } = field
          return (
            <Choice
              aria-label={label}
              options={field.options}
              value={key === 'language' ? getLanguage().split('-')[0] : values[key]}
              onChange={(value) => {
                if (key === 'language') return setLanguage(value)
                Object.assign(values, { [key]: value })
              }}
            />
          )
        }
        case 'number':
          return (
            <InputNum
              aria-label={label}
              value={values[field.key]}
              onChange={(value) => {
                if (value != null) Object.assign(values, { [field.key]: value })
              }}
            />
          )
      }
    }
    return (
      <div>
        <FieldRow label={label}>{control()}</FieldRow>
        {field.descriptionKey && <Text tone='muted'>{t(field.descriptionKey)}</Text>}
      </div>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    padding: var(--space-xl);
    &-fields {
      display: grid;
      gap: var(--space-md);
      padding-top: var(--space-md);
    }
  }
`)
