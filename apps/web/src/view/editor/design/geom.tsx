import { css } from '@emotion/css'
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

export const DesignGeomComp: FC<{}> = observer(({}) => {
  const { selectionProjection, geometryAction, stageViewport } = useEditorServices()
  const { currentFields, currentGeometry } = selectionProjection
  const currentKeys = new Set(currentFields.map(({ key }) => key))
  const { zoom } = stageViewport

  if (!currentFields.length) return null

  return (
    <G className={geomCls()} horizontal='auto auto' gap={8}>
      <GeomItem
        label={<Icon src={Assets.editor.design.geom.x} />}
        geomKey='x'
        value={currentGeometry.x as number | typeof MIXED_VALUE}
        slideRate={1 / zoom}
      />
      <GeomItem
        label={<Icon src={Assets.editor.design.geom.y} />}
        geomKey='y'
        value={currentGeometry.y as number | typeof MIXED_VALUE}
        slideRate={1 / zoom}
      />
      <G
        className={geomCls('size')}
        horizontal='minmax(0, 1fr) minmax(0, 1fr)'
        gap={8}>
        <GeomItem
          label={<Icon src={Assets.editor.design.geom.width} />}
          geomKey='width'
          value={currentGeometry.width as number | typeof MIXED_VALUE}
          slideRate={1 / zoom}
        />
        <Btn
          type='button'
          className={geomCls('lock-aspect-ratio')}
          title={t('lock aspect ratio')}
          active={currentGeometry.aspectRatio === true}
          onClick={() => {
            geometryAction.setGeometry(
              'aspectRatio',
              currentGeometry.aspectRatio !== true,
            )
          }}
          icon={<Icon src={Assets.editor.design.geom.lockAspectRatio} />}
        />
        <GeomItem
          label={<Icon src={Assets.editor.design.geom.height} />}
          geomKey='height'
          value={currentGeometry.height as number | typeof MIXED_VALUE}
          slideRate={1 / zoom}
        />
      </G>
      <GeomItem
        label={<Icon src={Assets.editor.design.geom.rotate} />}
        geomKey='rotation'
        value={currentGeometry.rotation as number | typeof MIXED_VALUE}
        formatter={angleFormatter}
        parser={angleParser}
      />
      <FlipComp />
      {currentKeys.has('radius') && (
        <GeomItem
          label={<Icon src={Assets.editor.design.geom.cornerRadius} />}
          geomKey='radius'
          value={currentGeometry.radius as number | typeof MIXED_VALUE}
          slideRate={1 / zoom}
        />
      )}
      {currentKeys.has('startAngle') && <ArcGeomComp />}
    </G>
  )
})

const FlipComp: FC<{}> = observer(({}) => {
  const { geometryAction } = useEditorServices()

  return (
    <G className={flipCls()} horizontal='repeat(3, minmax(0, 1fr))'>
      <Btn
        type='button'
        size='sm'
        className={flipCls('button')}
        title='flipX'
        onClick={() => geometryAction.flipSelected('x')}
        icon={<Icon src={Assets.editor.design.geom.flipHorizontal} />}
      />
      <Btn
        type='button'
        size='sm'
        className={flipCls('button')}
        title='flipY'
        onClick={() => geometryAction.flipSelected('y')}
        icon={<Icon src={Assets.editor.design.geom.flipVertical} />}
      />
      <Btn
        type='button'
        size='sm'
        className={flipCls('button')}
        title='rotate90'
        onClick={() => geometryAction.rotateSelected90()}
        icon={<Icon src={Assets.editor.design.geom.rotate90} />}
      />
    </G>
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
    <G className={arcGeomCls()} horizontal='1.2fr 1fr 1fr'>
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
        prefix={label}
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
    padding: 12px;
    height: fit-content;
    border-bottom: var(--border-width) solid var(--border-color);

    &-size {
      grid-column: 1 / -1;
    }
    &-lock-aspect-ratio {
      position: absolute;
      z-index: 1;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: transparent;
      color: rgba(0, 0, 0, 0.65);
      &:hover,
      &[data-active='true'] {
        background: transparent;
        color: var(--color);
      }
    }
  }
`)

const flipCls = classes(css`
  @layer local-components {
    overflow: hidden;
    border-radius: var(--radius-md);

    &-button {
      width: 100%;
      border-radius: 0;
      background: var(--bg-subtle);
      & + & {
        border-left: 1px solid var(--border-color);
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
      background: white;
      outline: 1px solid var(--color);
      outline-offset: -1px;
    }

    &-input {
      border-radius: 0;
      background: transparent;
      &:focus-within {
        position: relative;
        z-index: 1;
        outline: none;
        background: transparent;
      }
      & + & {
        border-left: 1px solid var(--border-color);
      }
    }
    &-slide-handle {
      width: 4px;
      height: 16px;
    }
  }
`)
