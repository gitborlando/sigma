import { css, cx } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useState } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { Settings } from 'lucide-react'
import { FieldRow } from 'src/view/component/pattern/field-row'
import { Btn } from 'src/view/component/primitive/btn'
import { EditorPanel } from 'src/view/editor/common/editor-panel'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Segments } from 'src/view/component/control/segments'
import { useEditorServices } from 'src/view/hooks/use-services'
import { getLanguage, setLanguage, t } from 'src/shared/i18n'

export const EditorHeaderSettingComp: FC<{}> = observer(({}) => {
  const [showSetting, setShowSetting] = useState(false)
  return (
    <>
      <Btn
        size='md'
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
        <G className={settingCls()} gap={8}>
          <CommonSettingComp />
        </G>
      </EditorPanel>
    </>
  )
})

export const CommonSettingComp: FC<{}> = observer(({}) => {
  const { setting } = useEditorServices()
  const {
    autosave,
    showFPS,
    devMode,
    ignoreUnVisible,
    needSliceRender,
    showDirtyRect,
    fullRender,
  } = setting.values

  return (
    <G gap={8}>
      <FieldRow label={t('language')}>
        <Segments
          options={[
            { label: 'English', value: 'en' },
            { label: '中文', value: 'zh' },
          ]}
          value={getLanguage()}
          onChange={(value) => setLanguage(value as 'zh' | 'en')}
        />
      </FieldRow>
      <BooleanSettingComp
        label={t('auto save')}
        value={autosave}
        onChange={(value) => (setting.values.autosave = value)}
      />
      <BooleanSettingComp
        label={t('dev mode')}
        value={devMode}
        onChange={(value) => (setting.values.devMode = value)}
      />
      <BooleanSettingComp
        label={t('full render')}
        value={fullRender}
        onChange={(value) => (setting.values.fullRender = value)}
      />
      <BooleanSettingComp
        label={t('show dirty rect')}
        value={showDirtyRect}
        onChange={(value) => (setting.values.showDirtyRect = value)}
      />
      <BooleanSettingComp
        label={t('skip render unrecognizable node')}
        value={ignoreUnVisible}
        onChange={(value) => (setting.values.ignoreUnVisible = value)}
      />
      <BooleanSettingComp
        label={t('slice render optimization when zoom')}
        value={needSliceRender}
        onChange={(value) => (setting.values.needSliceRender = value)}
      />
      <BooleanSettingComp
        label={t('show FPS')}
        value={showFPS}
        onChange={(value) => (setting.values.showFPS = value)}
      />
    </G>
  )
})

const BooleanSettingComp: FC<{
  label: string
  value: boolean
  onChange: (value: boolean) => void
}> = ({ label, value, onChange }) => {
  return (
    <FieldRow label={label}>
      <SwitchComp value={value} onChange={onChange} />
    </FieldRow>
  )
}

const SwitchComp: FC<{ value: boolean; onChange: (value: boolean) => void }> = ({
  value,
  onChange,
}) => {
  return (
    <G className={switchCls()} onClick={() => onChange(!value)}>
      <G className={cx(switchCls('inner'), value && switchCls('inner-checked'))}></G>
    </G>
  )
}

export const settingCls = classes(css`
  @layer local-components {
    padding: 12px;
    height: fit-content;
  }
`)

export const switchCls = classes(css`
  @layer local-components {
    width: 36px;
    height: 18px;
    border-radius: 99px;
    padding: 3px;
    cursor: pointer;
    outline: 1px solid var(--bg-subtle);

    &-inner {
      width: 12px;
      height: 12px;
      border-radius: 99px;
      background-color: #b8b8b8;
      transition: all 0.3s ease;

      &-checked {
        background-color: hsl(var(--hue), 100%, 60%);
        transform: translateX(calc(100% + 6px));
      }
    }
  }
`)
