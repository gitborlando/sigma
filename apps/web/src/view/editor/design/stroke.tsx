import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { Assets } from 'src/view/assets/assets'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { Plus, Settings2 } from 'lucide-react'
import { type FC, Fragment, type ReactNode, useRef, useState } from 'react'
import { Btn } from 'src/view/component/primitive/btn'
import { InspectorPanel } from 'src/view/editor/design/share/inspector-panel'
import { InputNum } from 'src/view/component/control/input-num'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Menu, MenuItem } from 'src/view/component/control/menu'
import { Segments } from 'src/view/component/control/segments'
import { Select } from 'src/view/component/control/select'
import { Icon } from 'src/view/component/primitive/svg-icon'
import { Text } from 'src/view/component/primitive/text'
import { PaintRow } from 'src/view/editor/design/share/paint-row'
import { PanelSection } from 'src/view/component/pattern/panel-section'
import { useEditorServices } from 'src/view/hooks/use-services'

const alignOptions = [
  { label: 'inner', value: 'inner' },
  { label: 'center', value: 'center' },
  { label: 'outer', value: 'outer' },
]

const styleOptions = [
  { label: 'solid', value: 'solid' },
  { label: 'dashed', value: 'dashed' },
]

const strokeSideOptions = [
  { label: 'all sides', value: 'all', icon: Assets.editor.design.stroke.sideAll },
  { label: 'top side', value: 'top', icon: Assets.editor.design.stroke.sideTop },
  {
    label: 'right side',
    value: 'right',
    icon: Assets.editor.design.stroke.sideRight,
  },
  {
    label: 'bottom side',
    value: 'bottom',
    icon: Assets.editor.design.stroke.sideBottom,
  },
  { label: 'left side', value: 'left', icon: Assets.editor.design.stroke.sideLeft },
] satisfies {
  label: string
  value: Exclude<S.StrokeSide['type'], 'custom'>
  icon: string
}[]

const capOptions = [
  {
    label: <Icon src={Assets.editor.design.stroke.capButt} />,
    value: 'butt',
    title: 'butt cap',
  },
  {
    label: <Icon src={Assets.editor.design.stroke.capSquare} />,
    value: 'square',
    title: 'square cap',
  },
  {
    label: <Icon src={Assets.editor.design.stroke.capRound} />,
    value: 'round',
    title: 'round cap',
  },
]

const joinOptions = [
  {
    label: <Icon src={Assets.editor.design.stroke.joinMiter} />,
    value: 'miter',
    title: 'miter join',
  },
  {
    label: <Icon src={Assets.editor.design.stroke.joinRound} />,
    value: 'round',
    title: 'round join',
  },
  {
    label: <Icon src={Assets.editor.design.stroke.joinBevel} />,
    value: 'bevel',
    title: 'bevel join',
  },
]

export const DesignStrokeComp: FC<{}> = observer(({}) => {
  const { selectionProjection, styleAction } = useEditorServices()
  const { stroke } = selectionProjection

  return (
    <PanelSection
      title={t('stroke')}
      actions={
        <Fragment>
          {(stroke?.fills?.length || 0) > 0 && <StrokeSideSelect />}
          <Btn
            className={cls('header-action')}
            size='xs'
            title={t('add stroke fill')}
            icon={<Lucide icon={Plus} />}
            onClick={() => styleAction.addStrokeFill()}
          />
        </Fragment>
      }>
      {stroke && stroke.fills.length > 0 && (
        <G vertical gap='7px'>
          <G
            horizontal='minmax(0, 1fr) minmax(0, 1.24fr) auto'
            gap='var(--space-xs)'>
            <StrokeNumberInput
              field='width'
              value={stroke.width}
              onCommit={(width) => styleAction.setStrokeField('width', width)}
            />
            <Select
              options={alignOptions.map((option) => ({
                ...option,
                label: t(option.label),
              }))}
              value={stroke.align}
              onChange={(value) =>
                styleAction.setStrokeField('align', value as S.Stroke['align'])
              }
            />
            <StrokeSettingsPanel stroke={stroke} />
          </G>

          <div>
            {stroke.fills.map((fill, index) => (
              <PaintRow key={index} fill={fill} index={index} channel='stroke' />
            ))}
          </div>
        </G>
      )}
      {!stroke && <Text tone='secondary'>{t('mixed strokes')}</Text>}
    </PanelSection>
  )
})

const StrokeNumberInput: FC<{
  field: 'width' | 'dash' | 'gap'
  value: number
  onCommit: (value: number) => void
}> = observer(({ field, value, onCommit }) => {
  const { stageViewport, styleAction } = useEditorServices()
  const slide = useRef<ReturnType<typeof styleAction.startStrokeSlide>>()

  return (
    <InputNum<never>
      value={value}
      min={0}
      max={1000}
      slideRate={1 / stageViewport.zoom}
      prefix={<Icon src={Assets.editor.design.stroke.strokeWidth} />}
      beforeSlide={() => {
        slide.current = styleAction.startStrokeSlide(field)
      }}
      onSlide={(delta) => slide.current?.update(delta)}
      afterSlide={() => {
        slide.current?.commit()
        slide.current = undefined
      }}
      onCommit={(value) => onCommit(value ?? 0)}
    />
  )
})

const StrokeSideSelect: FC<{}> = observer(({}) => {
  const { selectionProjection, styleAction } = useEditorServices()
  const { strokeSide } = selectionProjection
  if (!strokeSide) return null
  const selectedOption =
    strokeSideOptions.find((option) => option.value === strokeSide?.type) ??
    strokeSideOptions[0]
  const menus: MenuItem[][] = [
    [
      ...strokeSideOptions.map((option) => ({
        name: t(option.label),
        checked: strokeSide?.type === option.value,
        onChecked: () => styleAction.setStrokeSide(option.value),
      })),
    ],
  ]

  return (
    <Menu positioning={{ placement: 'bottom-end' }} menus={menus}>
      <Btn
        className={cls('header-action')}
        size='xs'
        title={t('stroke side')}
        icon={<Icon src={selectedOption.icon} />}
      />
    </Menu>
  )
})

const StrokeSettingsPanel: FC<{ stroke: S.Stroke }> = observer(({ stroke }) => {
  const { yDoc } = useEditorServices()
  const [trigger, setTrigger] = useState<HTMLButtonElement>()

  return (
    <>
      <Btn
        size='sm'
        title={t('stroke settings')}
        active={!!trigger}
        icon={<Lucide icon={Settings2} />}
        onClick={(event) => setTrigger(trigger ? undefined : event.currentTarget)}
      />
      {trigger && !yDoc.readOnly && (
        <InspectorPanel
          trigger={trigger}
          title={t('stroke settings')}
          onShow={(open) => !open && setTrigger(undefined)}>
          <StrokeSettings stroke={stroke} />
        </InspectorPanel>
      )}
    </>
  )
})

const StrokeSettings: FC<{ stroke: S.Stroke }> = observer(({ stroke }) => {
  const { styleAction } = useEditorServices()

  return (
    <G vertical gap='var(--space-md)' className={cls('settings-body')}>
      <StrokeSettingRow label={t('style')}>
        <Select
          options={styleOptions.map((option) => ({
            ...option,
            label: t(option.label),
          }))}
          value={stroke.style}
          onChange={(value) =>
            styleAction.setStrokeField('style', value as S.Stroke['style'])
          }
        />
      </StrokeSettingRow>

      {stroke.style === 'dashed' && (
        <>
          <StrokeSettingRow label={t('dash')}>
            <StrokeNumberInput
              field='dash'
              value={stroke.dash}
              onCommit={(dash) => styleAction.setStrokeField('dash', dash)}
            />
          </StrokeSettingRow>

          <StrokeSettingRow label={t('gap')}>
            <StrokeNumberInput
              field='gap'
              value={stroke.gap}
              onCommit={(gap) => styleAction.setStrokeField('gap', gap)}
            />
          </StrokeSettingRow>
        </>
      )}

      <StrokeSettingRow label={t('cap')}>
        <Segments
          fullWidth
          options={capOptions.map((option) => ({
            ...option,
            title: t(option.title),
          }))}
          value={stroke.cap}
          onChange={(value) =>
            styleAction.setStrokeField('cap', value as S.Stroke['cap'])
          }
        />
      </StrokeSettingRow>

      <StrokeSettingRow label={t('join')}>
        <Segments
          fullWidth
          options={joinOptions.map((option) => ({
            ...option,
            title: t(option.title),
          }))}
          value={stroke.join}
          onChange={(value) =>
            styleAction.setStrokeField('join', value as S.Stroke['join'])
          }
        />
      </StrokeSettingRow>
    </G>
  )
})

const StrokeSettingRow: FC<{ label: string; children: ReactNode }> = ({
  label,
  children,
}) => (
  <G horizontal='minmax(0, 1fr) minmax(0, 2fr)' ai='center' gap='var(--space-md)'>
    <span className={cls('field-label')}>{label}</span>
    {children}
  </G>
)

const cls = classes(css`
  @layer local-components {
    &-header-action {
      margin-block: -1px;
      width: var(--size-sm);
    }
    &-field-label {
      color: var(--text-secondary);
      font-size: var(--font-size-sm);
    }
    &-settings-body {
      padding: var(--space-lg);
      height: auto;
    }
  }
`)
