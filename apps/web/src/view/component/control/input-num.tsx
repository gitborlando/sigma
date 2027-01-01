import { Dragger } from '@gitborlando/toolkit/browser'
import RcInputNumber, { type InputNumberProps } from '@rc-component/input-number'
import { css, cx } from '@emotion/css'
import {
  forwardRef,
  useLayoutEffect,
  useRef,
  type ForwardedRef,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { fieldBoxCls as cls } from 'src/view/component/utils/field-box'
import { mergeRefs } from 'src/view/component/utils/merge-refs'

type InputNumSpecialValue = string | symbol

export interface InputNumProps<
  SpecialValue extends InputNumSpecialValue = never,
> extends Omit<
  InputNumberProps<number>,
  'prefix' | 'suffix' | 'size' | 'value' | 'onChange'
> {
  variant?: 'filled' | 'plain'
  size?: 'xs' | 'sm' | 'md' | 'lg'
  autoSelect?: boolean
  controls?: boolean
  value?: number | SpecialValue | Nil
  suffix?: ReactNode
  prefix?: ReactNode
  specialValue?: { value: SpecialValue; label: string }
  onChange?: (value: number | SpecialValue | Nil) => void
  onCommit?: (value: number | SpecialValue | Nil) => void
}

type InputNumComp = <SpecialValue extends InputNumSpecialValue = never>(
  props: InputNumProps<SpecialValue> &
    InputNumSliderProps & { ref?: ForwardedRef<HTMLInputElement> },
) => ReactNode

export const InputNum = forwardRef<
  HTMLInputElement,
  InputNumProps<InputNumSpecialValue> & InputNumSliderProps
>(
  (
    {
      className,
      style,
      variant = 'filled',
      size = 'sm',
      autoSelect = true,
      controls = false,
      suffix,
      prefix,
      onChange,
      onCommit,
      disabled,
      value,
      specialValue,
      placeholder,
      onFocus,
      onBlur,
      onPressEnter,
      onStep,
      formatter,
      parser,
      slideRate = 1,
      beforeSlide,
      onSlide,
      afterSlide,
      ...rest
    },
    ref,
  ) => {
    const isSpecialValue = specialValue !== undefined && value === specialValue.value
    const inputValue = typeof value === 'number' || value == null ? value : null
    const inputRef = useRef<HTMLInputElement>(null)
    const state = useRef({
      lastValue: value,
      curValue: value,
      isFocusing: false,
      isSliding: false,
    }).current

    useLayoutEffect(() => {
      state.curValue = value

      if (!state.isFocusing && !state.isSliding) {
        state.lastValue = value
      }
    }, [value])

    const handleChange = (value: number | Nil) => {
      state.curValue = value
      onChange?.(value)
    }

    const handleEnd = (changed = !Object.is(state.curValue, state.lastValue)) => {
      if (!changed) return

      state.lastValue = state.curValue
      onCommit?.(state.curValue)
    }

    return (
      <div
        className={cx(cls(), className)}
        style={style}
        data-variant={variant}
        data-size={size}
        data-disabled={disabled}
        onBlur={() => {
          handleEnd()
          state.isFocusing = false
        }}>
        <RcInputNumber
          {...rest}
          ref={mergeRefs(ref, inputRef)}
          className={numberCls}
          prefixCls={`${cls()}-number`}
          classNames={{
            input: cls('input'),
            prefix: cls('prefix'),
            suffix: cls('addon'),
          }}
          value={inputValue}
          placeholder={isSpecialValue ? specialValue.label : placeholder}
          disabled={disabled}
          controls={controls}
          prefix={
            onSlide ? (
              <SliderWrapperComp
                slideRate={slideRate}
                beforeSlide={() => {
                  state.isSliding = true
                  beforeSlide?.()
                }}
                onSlide={onSlide}
                afterSlide={(changed) => {
                  state.isSliding = false
                  if (!afterSlide) return handleEnd(changed)

                  state.lastValue = state.curValue
                  afterSlide(changed)
                }}>
                {prefix}
              </SliderWrapperComp>
            ) : (
              prefix
            )
          }
          suffix={suffix}
          onChange={handleChange}
          onBlur={onBlur}
          onPressEnter={(e) => {
            onPressEnter?.(e)
            handleEnd()
            inputRef.current?.blur()
          }}
          onFocus={(e) => {
            state.isFocusing = true
            onFocus?.(e)
            if (autoSelect) {
              inputRef.current?.select()
            }
          }}
          onStep={(stepValue, info) => {
            onStep?.(stepValue, info)
            handleEnd()
          }}
          formatter={
            isSpecialValue
              ? (_, { userTyping, input }) => (userTyping ? input : '')
              : formatter
          }
          parser={parser}
        />
      </div>
    )
  },
) as InputNumComp

interface InputNumSliderProps {
  slideRate?: number
  beforeSlide?: () => void
  onSlide?: (value: number) => void
  afterSlide?: (changed: boolean) => void
}

const SliderWrapperComp = ({
  children,
  slideRate = 1,
  beforeSlide,
  onSlide,
  afterSlide,
}: InputNumSliderProps & { children: ReactNode }) => {
  const handleMouseDown = (e: MouseEvent) => {
    new Dragger({})
      .needInfinity()
      .onStart(() => beforeSlide?.())
      .onMove(({ delta }) => onSlide?.((delta?.x ?? 0) * slideRate))
      .onDestroy(({ moved }) => afterSlide?.(moved))
      .start(e)
  }

  return (
    <span onMouseDown={handleMouseDown} className={sliderWrapperCls}>
      {children}
    </span>
  )
}

// Keep the rc root in the event tree so its blur normalization runs before commit.
const numberCls = css`
  @layer local-components {
    display: contents;
    & input {
      font-variant-numeric: tabular-nums;
    }
  }
`

const sliderWrapperCls = css`
  @layer local-components {
    display: inline-flex;
    width: fit-content;
    height: fit-content;
    cursor: e-resize;
  }
`
