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
import { max, min } from 'src/editor/geometry'
import { IRGBA } from 'src/shared/color'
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
  onEnd: () => void
  className?: string
}> = observer(({ color, onChange, onEnd, className }) => {
  const [state, setState] = useState(() => createColorState(color))
  const editing = useRef(false)

  useEffect(() => {
    if (!editing.current) setState(createColorState(color))
  }, [color])

  const changeColor = (next: typeof state) => {
    editing.current = true
    setState(next)
    const { hue, saturation, value, alpha } = next
    const { r, g, b } = Color.hsv(hue, saturation, value).rgb().round().object()
    onChange({ r, g, b, a: alpha })
  }

  const finishEdit = () => {
    editing.current = false
    onEnd()
  }

  return (
    <Context.Provider value={{ state, changeColor, onEnd: finishEdit }}>
      <G className={cx(cls(), className)}>
        <SquareComp />
        <G
          horizontal='auto 1fr'
          gap={12}
          style={{ height: 36, alignItems: 'center' }}>
          <EyeDropperComp />
          <G style={{ alignContent: 'space-around' }}>
            <HueComp />
            <AlphaComp />
          </G>
        </G>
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
    return `linear-gradient(0deg, rgba(0,0,0,1), rgba(0,0,0,0)),
            linear-gradient(90deg, rgba(255,255,255,1), rgba(255,255,255,0)),
            hsl(${hue}, 100%, 50%)`
  }, [hue])

  const changePoint = (x: number, y: number) => {
    const { left, top, width, height } = ref.current!.getBoundingClientRect()
    x = max(0, min(1, (x - left) / width))
    y = max(0, min(1, (y - top) / height))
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
    x = max(0, min(1, (x - left) / width))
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
          transform: `translate(-50%, -3px)`,
          backgroundColor: Color.hsl(hue, 100, 50).string(),
        }}
      />
    </G>
  )
})

const AlphaComp: FC<{}> = observer(({}) => {
  const { state, changeColor, onEnd } = useContext(Context)
  const { alpha } = state
  const slider = useSlider((alpha) => changeColor({ ...state, alpha }), onEnd)
  return (
    <G className={cls('alpha')} {...slider}>
      <G
        className={cls('pointer')}
        style={{
          left: `${alpha * 100}%`,
          transform: `translate(-50%, -3px)`,
          backgroundColor: Color.hsl(0, 0, 50, alpha).string(),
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
      style={{ border: '1px solid var(--border-color)' }}
      onClick={handleEyeDropper}
    />
  )
})

const cls = classes(css`
  @layer local-components {
    width: 216px;
    row-gap: 8px;
    touch-action: none;
    &-pointer {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 2px solid white;
      position: absolute;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
      z-index: 3;
      cursor: pointer;
    }
    &-square {
      width: 216px;
      height: 172px;
      z-index: 0;
      &-background {
        border-radius: 3px;
      }
    }
    &-hue {
      height: 8px;
      border-radius: 99px;
      background: linear-gradient(
        90deg,
        #ff0000,
        #ffff00,
        #00ff00,
        #00ffff,
        #0000ff,
        #ff00ff,
        #ff0000
      );
    }
    &-alpha {
      height: 8px;
      border-radius: 99px;
      background: linear-gradient(to right, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.5));
    }
  }
`)
