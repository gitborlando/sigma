import { css } from '@emotion/css'
import { FlipHorizontal, FlipVertical, Link2, RotateCw, Scan } from 'lucide-react'
import { PanelSection } from 'src/view/component/pattern/panel-section'
import { Tooltip } from 'src/view/component/control/tooltip'
import { Lucide } from 'src/view/component/primitive/lucide'
import { observer } from 'mobx-react-lite'
import { type FC, type ReactNode, useRef } from 'react'
import { t } from 'src/shared/i18n'
import { Assets } from 'src/view/assets/assets'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { twoDecimal } from '@gitborlando/geo'
import { isNil } from 'es-toolkit'
import type { GeometryKey } from 'src/editor/doc/geometry-fields'
import { MIXED_VALUE } from 'src/shared/constant'
import { Btn } from 'src/view/component/primitive/btn'
import { InputNum, type InputNumProps } from 'src/view/component/control/input-num'
import { Icon } from 'src/view/component/primitive/svg-icon'
import { useEditorServices } from 'src/view/hooks/use-services'

export const DesignGeomComp = observer(() => {
  const { selectionProjection, geometryAction, stageViewport } = useEditorServices()
  const { currentFields, currentGeometry } = selectionProjection
  const currentKeys = new Set(currentFields.map(({ key }) => key))
  const { zoom } = stageViewport

  if (!currentFields.length) return null

  return (
    <PanelSection
      className={geomCls('section')}
      title={t('layout')}
      actions={<FlipComp />}>
      <div className={geomCls()}>
        <GeomItem
          label='X'
          geomKey='x'
          value={currentGeometry.x as number | typeof MIXED_VALUE}
          slideRate={1 / zoom}
        />
        <GeomItem
          label='Y'
          geomKey='y'
          value={currentGeometry.y as number | typeof MIXED_VALUE}
          slideRate={1 / zoom}
        />
        <div className={geomCls('size')}>
          <GeomItem
            label='W'
            geomKey='width'
            value={currentGeometry.width as number | typeof MIXED_VALUE}
            slideRate={1 / zoom}
          />
          <Btn
            type='button'
            size='xs'
            className={geomCls('lock-aspect-ratio')}
            title={t('lock aspect ratio')}
            active={currentGeometry.aspectRatio === true}
            aria-pressed={currentGeometry.aspectRatio === true}
            onClick={() => {
              geometryAction.setGeometry(
                'aspectRatio',
                currentGeometry.aspectRatio !== true,
              )
            }}
            icon={<Lucide icon={Link2} />}
          />
          <GeomItem
            label='H'
            geomKey='height'
            value={currentGeometry.height as number | typeof MIXED_VALUE}
            slideRate={1 / zoom}
          />
        </div>
        <GeomItem
          label={<Lucide icon={RotateCw} />}
          geomKey='rotation'
          value={currentGeometry.rotation as number | typeof MIXED_VALUE}
          formatter={angleFormatter}
          parser={angleParser}
        />
        {currentKeys.has('radius') && (
          <GeomItem
            label={<Lucide icon={Scan} />}
            geomKey='radius'
            value={currentGeometry.radius as number | typeof MIXED_VALUE}
            slideRate={1 / zoom}
          />
        )}
        {currentKeys.has('startAngle') && <ArcGeomComp />}
      </div>
    </PanelSection>
  )
})

const FlipComp = observer(() => {
  const { geometryAction } = useEditorServices()
  const actions = [
    {
      title: t('flip horizontal'),
      icon: FlipHorizontal,
      run: () => geometryAction.flipSelected('x'),
    },
    {
      title: t('flip vertical'),
      icon: FlipVertical,
      run: () => geometryAction.flipSelected('y'),
    },
  ]

  return (
    <>
      {actions.map(({ title, icon, run }) => (
        <Tooltip key={title} content={title}>
          <Btn
            className={geomCls('header-action')}
            size='xs'
            aria-label={title}
            onClick={run}
            icon={<Lucide icon={icon} />}
          />
        </Tooltip>
      ))}
      <Tooltip content={t('rotate 90')}>
        <Btn
          size='xs'
          aria-label={t('rotate 90')}
          onClick={() => geometryAction.rotateSelected90()}>
          +90°
        </Btn>
      </Tooltip>
    </>
  )
})

type ArcGeomValue = number | typeof MIXED_VALUE

const angleFormatter: InputNumProps['formatter'] = (value, { userTyping, input }) =>
  userTyping ? input : `${twoDecimal(Number(value ?? 0))}°`
const angleParser: InputNumProps['parser'] = (value) =>
  Number(value?.replace('°', ''))

const ArcGeomComp: FC<{}> = observer(({}) => {
  const { selectionProjection } = useEditorServices()
  const { currentGeometry } = selectionProjection
  const startAngle = currentGeometry.startAngle as ArcGeomValue
  const sweepAngle = currentGeometry.sweepAngle as ArcGeomValue
  const innerRate = currentGeometry.innerRate as ArcGeomValue

  return (
    <G className={arcGeomCls()} horizontal='repeat(3, minmax(0, 1fr))'>
      <GeomItem
        className={arcGeomCls('input')}
        label={<Icon src={Assets.editor.design.geom.innerRadiusRatio} />}
        value={startAngle}
        geomKey='startAngle'
        formatter={angleFormatter}
        parser={angleParser}
      />
      <GeomItem
        className={arcGeomCls('input')}
        label={<span className={arcGeomCls('slide-handle')} />}
        value={sweepAngle}
        geomKey='sweepAngle'
        formatter={angleFormatter}
        parser={angleParser}
      />
      <GeomItem
        className={arcGeomCls('input')}
        label={<span className={arcGeomCls('slide-handle')} />}
        value={innerRate}
        geomKey='innerRate'
        slideRate={0.01}
        formatter={(value, { userTyping, input }) =>
          userTyping ? input : `${twoDecimal(Number(value ?? 0) * 100)}%`
        }
        parser={(value) => Number(value?.replace('%', '')) / 100}
      />
    </G>
  )
})

const GeomItem: FC<{
  className?: string
  label: ReactNode
  geomKey: GeometryKey
  value: number | typeof MIXED_VALUE
  slideRate?: number
  formatter?: InputNumProps['formatter']
  parser?: InputNumProps['parser']
}> = observer(
  ({
    className,
    label,
    geomKey,
    value,
    slideRate = 1,
    parser,
    formatter = ((value, { userTyping, input }) =>
      userTyping || isNil(value)
        ? input
        : `${twoDecimal(Number(value))}`) as InputNumProps['formatter'],
  }) => {
    const { geometryAction } = useEditorServices()
    const slideSessionRef =
      useRef<ReturnType<typeof geometryAction.startSlideGeometry>>()

    const handleEnd = (value: number | typeof MIXED_VALUE | Nil) => {
      if (!isNil(value) && value !== MIXED_VALUE)
        geometryAction.setGeometry(geomKey, value)
    }

    return (
      <InputNum
        className={className}
        variant={className ? 'plain' : 'filled'}
        prefix={<span className={geomCls('prefix')}>{label}</span>}
        value={value}
        formatter={formatter}
        parser={parser}
        specialValue={{ value: MIXED_VALUE, label: t('mixed') }}
        slideRate={slideRate}
        beforeSlide={() => {
          slideSessionRef.current = geometryAction.startSlideGeometry(geomKey)
        }}
        onSlide={(delta) => slideSessionRef.current?.update(delta)}
        afterSlide={() => {
          slideSessionRef.current?.commit()
          slideSessionRef.current = undefined
        }}
        onCommit={handleEnd}
      />
    )
  },
)

const geomCls = classes(css`
  @layer local-components {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-sm) var(--space-md);
    margin-top: 1px;
    &-section > [data-part='content'] {
      display: flow-root;
    }
    &-header-action {
      margin-block: -1px;
      width: var(--size-sm);
    }
    & > *,
    &-size > * {
      min-width: 0;
    }
    &-size {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: minmax(0, 1fr) var(--size-xs) minmax(0, 1fr);
      gap: var(--space-xs);
      align-items: center;
    }
    &-prefix {
      display: inline-flex;
      color: var(--text-secondary);
    }
    &-lock-aspect-ratio {
      color: var(--text-secondary);
      border-radius: var(--radius-sm);
      &[data-active='true'] {
        background: var(--accent-soft);
        color: var(--accent-strong);
      }
    }
  }
`)

const arcGeomCls = classes(css`
  @layer local-components {
    grid-column: 1 / -1;
    overflow: hidden;
    background: var(--bg-subtle);
    border-radius: var(--radius-md);
    &:focus-within {
      background: var(--bg-surface);
      box-shadow: var(--focus-ring);
    }

    & > &-input {
      min-width: 0;
      padding-inline: var(--space-xs);
      gap: var(--space-xs);
      border-radius: 0;
      &:not(:first-child) {
        border-left: var(--border-width) solid var(--border-subtle);
      }
    }
    &-slide-handle {
      width: var(--space-sm);
      height: var(--icon-size-sm);
    }
  }
`)
