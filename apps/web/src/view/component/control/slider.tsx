import { Slider as ArkSlider } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { classes } from 'src/view/styles/classes'

export interface SliderProps extends Omit<
  ComponentPropsWithoutRef<typeof ArkSlider.Root>,
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'onValueChange'
  | 'onValueChangeEnd'
  | 'children'
  | 'aria-label'
> {
  'aria-label'?: string
  value?: number
  defaultValue?: number
  size?: 'xs' | 'sm' | 'md' | 'lg'
  onChange?: (value: number) => void
  onCommit?: (value: number) => void
}

export const Slider = forwardRef<HTMLDivElement, SliderProps>(
  (
    {
      value,
      defaultValue = 0,
      min = 0,
      max = 100,
      step = 1,
      size = 'sm',
      onChange,
      onCommit,
      className,
      'aria-label': ariaLabel,
      ...rest
    },
    ref,
  ) => (
    <ArkSlider.Root
      {...rest}
      ref={ref}
      min={min}
      max={max}
      step={step}
      aria-label={ariaLabel === undefined ? undefined : [ariaLabel]}
      value={value === undefined ? undefined : [value]}
      defaultValue={[defaultValue]}
      onValueChange={({ value }) => onChange?.(value[0])}
      onValueChangeEnd={({ value }) => onCommit?.(value[0])}
      data-size={size}
      className={cx(cls(), className)}>
      <ArkSlider.Control className={cls('control')}>
        <ArkSlider.Track className={cls('track')}>
          <ArkSlider.Range className={cls('range')} />
        </ArkSlider.Track>
        <ArkSlider.Thumb index={0} className={cls('thumb')}>
          <ArkSlider.HiddenInput />
        </ArkSlider.Thumb>
      </ArkSlider.Control>
    </ArkSlider.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      --slider-height: var(--size-sm);
      width: 100%;
    }
    &[data-size='xs'] {
      --slider-height: var(--size-xs);
    }
    &[data-size='sm'] {
      --slider-height: var(--size-sm);
    }
    &[data-size='md'] {
      --slider-height: var(--size-md);
    }
    &[data-size='lg'] {
      --slider-height: var(--size-lg);
    }
    &-control {
      display: flex;
      align-items: center;
      position: relative;
      height: var(--slider-height);
    }
    &-track {
      width: 100%;
      height: var(--space-xs);
      background: var(--bg-hover);
      border-radius: var(--radius-md);
      overflow: hidden;
    }
    &-range {
      height: 100%;
      background: var(--color);
    }
    &-thumb {
      width: calc(var(--slider-height) / 2);
      height: calc(var(--slider-height) / 2);
      border: var(--border-width) solid var(--color);
      border-radius: 50%;
      background: var(--bg-surface);
      box-shadow: var(--shadow-sm);
      cursor: grab;
      &:focus-visible {
        outline: var(--border-width) solid var(--color);
        outline-offset: var(--space-xs);
      }
      &[data-dragging] {
        cursor: grabbing;
      }
    }
    &[data-disabled] {
      opacity: 0.4;
    }
    &[data-disabled] &-thumb {
      cursor: not-allowed;
    }
  }
`)
