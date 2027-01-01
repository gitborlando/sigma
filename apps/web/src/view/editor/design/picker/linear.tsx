import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useRef, useState } from 'react'
import { t } from 'src/shared/i18n'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import type { PaintChannel } from 'src/editor/action/style'
import { makeLinearGradientCss, rgbaFromObject } from 'src/shared/color'
import { ColorPicker } from 'src/view/editor/design/picker/color-picker'
import { useFillEdit } from 'src/view/editor/design/picker/state'

export const PickerLinearComp: FC<{
  fill: S.FillLinear
  index: number
  channel: PaintChannel
}> = observer(({ fill, index, channel }) => {
  const { edit, commit } = useFillEdit(channel, index)
  const [stopIndex, setStopIndex] = useState(0)

  return (
    <G vertical='auto 1fr' className={cls()}>
      <StopsBar
        fill={fill}
        index={index}
        channel={channel}
        stopIndex={stopIndex}
        setStopIndex={setStopIndex}
      />
      <ColorPicker
        color={fill.stops[stopIndex].color}
        onChange={(color) =>
          edit().setGradientStopColor(stopIndex, rgbaFromObject(color))
        }
        onEnd={commit}
      />
    </G>
  )
})

const StopsBar: FC<{
  fill: S.FillLinear
  channel: PaintChannel
  index: number
  stopIndex: number
  setStopIndex: (index: number) => void
}> = observer(({ fill, channel, index, stopIndex, setStopIndex }) => {
  const { edit, commit } = useFillEdit(channel, index, t('move gradient point'))
  const stopBarRef = useRef<HTMLDivElement>(null)
  const drag = useRef({ x: 0, offset: 0 })

  const handleMove = (e: React.PointerEvent, pointIndex: number) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return

    const delta = (e.clientX - drag.current.x) / stopBarRef.current!.clientWidth
    const offset = Math.min(Math.max(drag.current.offset + delta, 0), 1)
    edit().setGradientStopOffset(pointIndex, offset)
  }

  return (
    <G horizontal center className={cls('stopBar')}>
      <G
        className={cls('stopBar-background')}
        style={{ background: makeLinearGradientCss(fill) }}>
        <G horizontal center className={cls('stopBar-track')} ref={stopBarRef}>
          {fill.stops.map((stop, index) => (
            <G
              key={index}
              className={cls('stopBar-stop')}
              data-active={stopIndex === index}
              style={{
                backgroundColor: `${stop.color}`,
                left: `${stop.offset * 100}%`,
              }}
              onPointerDown={(e) => {
                setStopIndex(index)
                drag.current = { x: e.clientX, offset: stop.offset }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => handleMove(e, index)}
              onLostPointerCapture={commit}
            />
          ))}
        </G>
      </G>
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    row-gap: var(--space-md);
    &-stopBar {
      height: var(--size-xs);
      border-radius: var(--radius-md);
      position: relative;
      &-background {
        height: var(--space-md);
        border-radius: var(--radius-md);
      }
      &-track {
        height: var(--space-md);
        width: calc(100% - var(--space-xl));
      }
      &-stop {
        touch-action: none;
        width: var(--space-xl);
        height: var(--space-xl);
        border-radius: 50%;
        position: absolute;
        border: calc(2 * var(--border-width)) solid var(--bg-surface);
        cursor: pointer;
        box-shadow: var(--shadow-raised);
        &[data-active='true'] {
          box-shadow: var(--focus-ring);
        }
      }
    }
  }
`)
