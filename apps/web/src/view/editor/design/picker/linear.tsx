import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useEffect, useRef, useState } from 'react'
import { t } from 'src/shared/i18n'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { Dragger } from '@gitborlando/toolkit/browser'
import { max, min } from 'src/editor/geometry'
import { makeLinearGradientCss, rgbaFromObject } from 'src/shared/color'
import { ColorPicker } from 'src/view/editor/design/picker/color-picker'
import { useEditorServices } from 'src/view/hooks/use-services'

export const PickerLinearComp: FC<{ fill: S.FillLinear; index: number }> = observer(
  ({ fill, index }) => {
    const { fillPicker, undo } = useEditorServices()
    const [stopIndex, setStopIndex] = useState(0)
    useEffect(() => setStopIndex(0), [index])

    const setStopColor = (color: string) => {
      fillPicker.setFill<S.FillLinear>((draft) => {
        draft.stops[stopIndex].color = color
      })
    }

    return (
      <G vertical='auto 1fr' className={cls()}>
        <StopsBar
          fill={fill}
          index={index}
          stopIndex={stopIndex}
          setStopIndex={setStopIndex}
        />
        <ColorPicker
          color={fill.stops[stopIndex].color}
          onChange={(color) => setStopColor(rgbaFromObject(color))}
          onEnd={() => undo.track('state', t('adjust color'))}
        />
      </G>
    )
  },
)

const StopsBar: FC<{
  fill: S.FillLinear
  index: number
  stopIndex: number
  setStopIndex: (index: number) => void
}> = ({ fill, index, stopIndex, setStopIndex }) => {
  const { fillPicker, undo } = useEditorServices()
  const stopBarRef = useRef<HTMLDivElement>(null)
  const [dragger] = useState(() => new Dragger())

  const handleMove = (e: React.MouseEvent, stopIndex: number) => {
    setStopIndex(stopIndex)
    dragger
      .onMove(({ delta }) => {
        const deltaOffset = delta.x / stopBarRef.current!.clientWidth
        fillPicker.setFill<S.FillLinear>((draft) => {
          const oldOffset = draft.stops[stopIndex].offset
          draft.stops[stopIndex].offset = min(max(oldOffset + deltaOffset, 0), 1)
        })
      })
      .onDestroy(({ moved }) => {
        if (!moved) return
        undo.track('state', t('move gradient point'))
      })
      .start(e)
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
              style={{
                backgroundColor: `${stop.color}`,
                left: `${stop.offset * 100}%`,
                ...(stopIndex === index && { outline: '2px solid var(--color)' }),
              }}
              onMouseDown={(e) => handleMove(e, index)}></G>
          ))}
        </G>
      </G>
    </G>
  )
}

const cls = classes(css`
  @layer local-components {
    row-gap: 8px;
    &-stopBar {
      width: 216px;
      height: 20px;
      border-radius: 99px;
      position: relative;
      &-background {
        height: 8px;
        border-radius: 99px;
      }
      &-track {
        height: 8px;
        width: calc(100% - 14px);
      }
      &-stop {
        width: 14px;
        height: 14px;
        border-radius: 99px;
        position: absolute;
        border: 2px solid white;
        cursor: pointer;
        box-shadow:
          0 0 3px 0px rgba(0, 0, 0, 0.7),
          inset 0 0 5px -2px rgba(0, 0, 0, 0.7);
      }
    }
  }
`)
