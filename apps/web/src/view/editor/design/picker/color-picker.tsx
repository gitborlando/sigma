import { css, cx } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import Color from 'color'
import { PipetteIcon } from 'lucide-react'
import {
  type FC,
  type PointerEvent,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { COLOR, type IRGBA } from 'src/shared/color'
import { t } from 'src/shared/i18n'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'

const createColorState = (color: Parameters<typeof Color>[0]) => {
  const result = Color(color)
  return {
    hue: result.hue(),
    saturation: result.saturationv(),
    value: result.value(),
    alpha: result.alpha(),
  }
}

const Context = createContext<{
  state: ReturnType<typeof createColorState>
  changeColor: (next: ReturnType<typeof createColorState>) => void
  onEnd: () => void
}>(null!)

export const ColorPicker: FC<{
  color: Parameters<typeof Color>[0]
  onChange: (color: IRGBA) => void
  onEnd: (color: IRGBA) => void
  className?: string
  opaque?: boolean
}> = observer(({ color, onChange, onEnd, className, opaque }) => {
  const [state, setState] = useState(() => createColorState(color))
  const editing = useRef<IRGBA>()

  useEffect(() => {
    if (!editing.current) setState(createColorState(color))
  }, [color])

  const changeColor = (next: typeof state) => {
    setState(next)
    const { hue, saturation, value, alpha } = next
    const { r, g, b } = Color.hsv(hue, saturation, value).rgb().round().object()
    editing.current = { r, g, b, a: alpha }
    onChange(editing.current)
  }

  const finishEdit = () => {
    const finalColor = editing.current
    editing.current = undefined
    if (finalColor) onEnd(finalColor)
  }

  return (
    <Context.Provider value={{ state, changeColor, onEnd: finishEdit }}>
      <G className={cx(cls(), className)}>
        <SquareComp />
        <div className={cls('controls')}>
          {'EyeDropper' in window && <EyeDropperComp />}
          <G ac='space-around'>
            <HueComp />
            {!opaque && <AlphaComp />}
          </G>
        </div>
      </G>
    </Context.Provider>
  )
})

const dragHandlers = (
  change: (x: number, y: number) => void,
  commit: () => void,
) => ({
  onPointerDown: (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    change(event.clientX, event.clientY)
  },
  onPointerMove: (event: PointerEvent) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      change(event.clientX, event.clientY)
    }
  },
  onLostPointerCapture: commit,
})

const SquareComp: FC<{}> = observer(({}) => {
  const { state, changeColor, onEnd } = useContext(Context)
  const { hue, saturation, value } = state

  const ref = useRef<HTMLDivElement>(null)

  const backgroundGradient = useMemo(() => {
    return `linear-gradient(0deg, ${COLOR.black}, transparent),
            linear-gradient(90deg, ${COLOR.white}, transparent),
            hsl(${hue}, 100%, 50%)`
  }, [hue])

  const changePoint = (x: number, y: number) => {
    const { left, top, width, height } = ref.current!.getBoundingClientRect()
    x = Math.max(0, Math.min(1, (x - left) / width))
    y = Math.max(0, Math.min(1, (y - top) / height))
    changeColor({ ...state, saturation: x * 100, value: (1 - y) * 100 })
  }

  return (
    <G ref={ref} className={cls('square')} {...dragHandlers(changePoint, onEnd)}>
      <G
        className={cls('square-background')}
        style={{ background: backgroundGradient }}
      />
      <G
        className={cls('pointer')}
        style={{
          left: `${saturation}%`,
          top: `${100 - value}%`,
          backgroundColor: Color.hsv(hue, saturation, value).string(),
          transform: `translate(-50%, -50%)`,
        }}
      />
    </G>
  )
})

const useSlider = (onValueChange: (value: number) => void, onEnd: () => void) => {
  const ref = useRef<HTMLDivElement>(null)

  const handleSetX = (x: number) => {
    const { left, width } = ref.current!.getBoundingClientRect()
    x = Math.max(0, Math.min(1, (x - left) / width))
    onValueChange(x)
  }

  return { ref, ...dragHandlers(handleSetX, onEnd) }
}

const HueComp: FC<{}> = observer(({}) => {
  const { state, changeColor, onEnd } = useContext(Context)
  const { hue } = state
  const slider = useSlider((x) => changeColor({ ...state, hue: x * 360 }), onEnd)
  return (
    <G className={cls('hue')} {...slider}>
      <G
        className={cls('pointer')}
        style={{
          left: `${(hue / 360) * 100}%`,
          top: '50%',
          transform: 'translate(-50%, -50%)',
          backgroundColor: Color.hsl(hue, 100, 50).string(),
        }}
      />
    </G>
  )
})

const AlphaComp: FC<{}> = observer(({}) => {
  const { state, changeColor, onEnd } = useContext(Context)
  const { alpha, hue, saturation, value } = state
  const color = Color.hsv(hue, saturation, value).rgb()
  const slider = useSlider((alpha) => changeColor({ ...state, alpha }), onEnd)
  return (
    <G
      className={cls('alpha')}
      style={{
        background: `linear-gradient(to right, transparent, ${color.string()})`,
      }}
      {...slider}>
      <G
        className={cls('pointer')}
        style={{
          left: `${alpha * 100}%`,
          top: '50%',
          transform: 'translate(-50%, -50%)',
          backgroundColor: color.alpha(alpha).string(),
        }}
      />
    </G>
  )
})

const EyeDropperComp: FC<{}> = observer(({}) => {
  const { changeColor, onEnd } = useContext(Context)
  const request = useRef<AbortController>()
  useEffect(() => () => request.current?.abort(), [])

  const handleEyeDropper = async () => {
    let hex: string
    try {
      // @ts-expect-error - EyeDropper API is experimental
      const eyeDropper = new EyeDropper()
      request.current = new AbortController()
      const result = await eyeDropper.open({ signal: request.current.signal })
      hex = result.sRGBHex
    } catch {
      return
    }

    changeColor(createColorState(hex))
    onEnd()
  }
  return (
    <Btn
      size='sm'
      icon={<Lucide icon={PipetteIcon} />}
      variant='outline'
      title={t('eye dropper')}
      onClick={handleEyeDropper}
    />
  )
})

const cls = classes(css`
  @layer local-components {
    row-gap: var(--space-md);
    touch-action: none;
    &-controls {
      display: flex;
      align-items: center;
      gap: var(--space-lg);
      height: var(--size-lg);
    }
    &-controls > button {
      flex: none;
    }
    &-pointer {
      width: var(--space-xl);
      height: var(--space-xl);
      border-radius: 50%;
      border: calc(2 * var(--border-width)) solid var(--bg-surface);
      position: absolute;
      box-shadow: var(--shadow-raised);
      z-index: 3;
      cursor: pointer;
    }
    &-square {
      height: auto;
      aspect-ratio: 5 / 4;
      z-index: 0;
      &-background {
        border-radius: var(--radius-md);
      }
    }
    &-hue,
    &-alpha {
      height: var(--space-md);
      border-radius: var(--radius-md);
    }
    &-hue {
      background: linear-gradient(
        90deg,
        ${[0, 60, 120, 180, 240, 300, 360]
          .map((hue) => Color.hsl(hue, 100, 50).rgb().string())
          .join(', ')}
      );
    }
  }
`)
