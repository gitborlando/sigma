import { cx } from '@emotion/css'
import {
  forwardRef,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { fieldBoxCls } from 'src/view/component/utils/field-box'
import { mergeRefs } from 'src/view/component/utils/merge-refs'

export interface InputProps extends Omit<
  ComponentPropsWithoutRef<'input'>,
  'prefix' | 'suffix' | 'size' | 'value' | 'defaultValue' | 'onChange'
> {
  variant?: 'filled' | 'plain'
  size?: 'xs' | 'sm' | 'md' | 'lg'
  autoSelect?: boolean
  value?: string | null
  defaultValue?: string
  prefix?: ReactNode
  suffix?: ReactNode
  validate?: (value: string) => boolean
  onChange?: (value: string) => void
  onCommit?: (value: string) => void
  onPressEnter?: (event: KeyboardEvent<HTMLInputElement>) => void
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      variant = 'filled',
      size = 'sm',
      autoSelect = true,
      value,
      defaultValue = '',
      prefix,
      suffix,
      disabled,
      validate,
      onChange,
      onCommit,
      onFocus,
      onBlur,
      onKeyDown,
      onPressEnter,
      ...rest
    },
    ref,
  ) => {
    const inputRef = useRef<HTMLInputElement>(null)
    const [inputValue, setInputValue] = useState(value ?? defaultValue)
    const state = useRef({
      lastValue: value ?? defaultValue,
      curValue: value ?? defaultValue,
      isFocusing: false,
    }).current

    useLayoutEffect(() => {
      if (value === undefined || state.isFocusing) return
      state.curValue = value ?? ''
      state.lastValue = state.curValue
      setInputValue(state.curValue)
    }, [value])

    const commit = () => {
      if (Object.is(state.curValue, state.lastValue)) return
      if (validate && !validate(state.curValue)) {
        state.curValue = state.lastValue
        setInputValue(state.lastValue)
        return
      }
      state.lastValue = state.curValue
      onCommit?.(state.curValue)
    }

    return (
      <label
        className={cx(fieldBoxCls(), className)}
        data-variant={variant}
        data-size={size}
        data-disabled={disabled}>
        {prefix && <span className={fieldBoxCls('prefix')}>{prefix}</span>}
        <input
          {...rest}
          ref={mergeRefs(ref, inputRef)}
          className={fieldBoxCls('input')}
          value={inputValue}
          disabled={disabled}
          onChange={(event) => {
            state.curValue = event.target.value
            setInputValue(state.curValue)
            onChange?.(state.curValue)
          }}
          onBlur={(event) => {
            state.isFocusing = false
            commit()
            onBlur?.(event)
          }}
          onFocus={(event) => {
            state.isFocusing = true
            state.lastValue = state.curValue
            onFocus?.(event)
            if (autoSelect) inputRef.current?.select()
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.defaultPrevented || event.nativeEvent.isComposing) return
            if (event.key === 'Escape') {
              state.curValue = state.lastValue
              setInputValue(state.lastValue)
              inputRef.current?.blur()
              return
            }
            if (event.key !== 'Enter') return
            onPressEnter?.(event)
            commit()
            inputRef.current?.blur()
          }}
        />
        {suffix && <span className={fieldBoxCls('addon')}>{suffix}</span>}
      </label>
    )
  },
)
