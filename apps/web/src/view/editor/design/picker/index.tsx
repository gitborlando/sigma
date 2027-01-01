import { css } from '@emotion/css'
import { match } from '@gitborlando/utils'
import { observer } from 'mobx-react-lite'
import { type FC, useEffect } from 'react'
import type { PaintChannel } from 'src/editor/action/style'
import { rgbToRgba } from 'src/shared/color'
import { t } from 'src/shared/i18n'
import { Segments } from 'src/view/component/control/segments'
import { G } from 'src/view/component/primitive/grid'
import { InspectorPanel } from 'src/view/editor/design/share/inspector-panel'
import { ColorPicker } from 'src/view/editor/design/picker/color-picker'
import { PickerImageComp } from 'src/view/editor/design/picker/image'
import { PickerLinearComp } from 'src/view/editor/design/picker/linear'
import { useDesignPicker, useFillEdit } from 'src/view/editor/design/picker/state'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

export const DesignPickerComp = observer(() => {
  const picker = useDesignPicker()
  const { selectionProjection, styleAction } = useEditorServices()
  const { channel, fillIndex, trigger } = picker
  const { selectionKey } = selectionProjection
  const fillCount = selectionProjection.getFillCount(channel)
  const fill = selectionProjection.getFill(channel, fillIndex)
  const valid = picker.isSessionValid(selectionKey, fillCount) && !!fill

  useEffect(() => {
    if (trigger && !valid) picker.close()
  }, [picker, trigger, valid])

  if (!valid || !fill || !trigger) return null

  const handleChangeFill = (type: S.Fill['type']) => {
    picker.fillCache.set(fill.type, fill)
    styleAction.changeFillType(channel, fillIndex, type, picker.fillCache.get(type))
  }

  const slot = { channel, index: fillIndex }
  return (
    <InspectorPanel
      title={t('color picker')}
      trigger={trigger}
      onShow={(show) => !show && picker.close()}>
      <G
        vertical
        className={cls('content')}
        gap='var(--space-lg)'
        key={`${channel}:${fillIndex}`}>
        <Segments
          fullWidth
          options={[
            { label: t('solid color'), value: 'color' },
            { label: t('linear'), value: 'linear' },
            { label: t('image'), value: 'image' },
          ]}
          value={fill.type}
          onChange={(value) => handleChangeFill(value as S.Fill['type'])}
        />
        {match(fill, 'type', {
          color: (fill) => <PickerSolidComp fill={fill} {...slot} />,
          linear: (fill) => <PickerLinearComp fill={fill} {...slot} />,
          image: (fill) => <PickerImageComp fill={fill} {...slot} />,
        })}
      </G>
    </InspectorPanel>
  )
})

export const PickerSolidComp: FC<{
  fill: S.FillColor
  channel: PaintChannel
  index: number
}> = observer(({ fill, channel, index }) => {
  const { edit, commit } = useFillEdit(channel, index)

  return (
    <G>
      <ColorPicker
        color={rgbToRgba(fill.color, fill.alpha)}
        onChange={(rgba) => edit().setSolidColor(rgba)}
        onEnd={commit}
      />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    &-content {
      padding: var(--space-lg);
      height: auto;
    }
  }
`)
