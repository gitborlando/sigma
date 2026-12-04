import { SegmentGroup } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes, withCssVars } from 'src/view/styles/classes'

export type SegmentOption = {
  label: ReactNode
  value: string
  title?: string
  disabled?: boolean
}

export interface SegmentsProps extends Omit<
  ComponentPropsWithoutRef<'div'>,
  'defaultValue' | 'onChange'
> {
  options: SegmentOption[]
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  size?: 'xs' | 'sm' | 'md' | 'lg'
  variant?: 'solid' | 'outline'
  fullWidth?: boolean
  itemWidth?: number
  disabled?: boolean
}

export const Segments = forwardRef<HTMLDivElement, SegmentsProps>(
  (
    {
      className,
      options,
      value,
      defaultValue,
      onChange,
      size = 'sm',
      variant = 'solid',
      fullWidth = false,
      itemWidth,
      disabled,
      style,
      ...rest
    },
    ref,
  ) => (
    <SegmentGroup.Root
      {...rest}
      ref={ref}
      value={value}
      defaultValue={defaultValue ?? options[0]?.value}
      onValueChange={({ value }) => {
        if (value != null) onChange?.(value)
      }}
      disabled={disabled}
      data-size={size}
      data-variant={variant}
      data-full-width={fullWidth}
      data-fixed-item-width={itemWidth !== undefined || undefined}
      style={withCssVars(style, {
        '--segment-item-width':
          itemWidth === undefined ? undefined : `${itemWidth}px`,
      })}
      className={cx(cls(), className)}>
      {options.map((option) => (
        <SegmentGroup.Item
          key={option.value}
          value={option.value}
          title={option.title}
          disabled={option.disabled}
          className={cls('item')}>
          <SegmentGroup.ItemText className={cls('item-text')}>
            {option.label}
          </SegmentGroup.ItemText>
          <SegmentGroup.ItemHiddenInput />
        </SegmentGroup.Item>
      ))}
      <SegmentGroup.Indicator className={cls('indicator')} />
    </SegmentGroup.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      width: fit-content;
      display: inline-flex;
      align-items: center;
      position: relative;
      isolation: isolate;
      height: var(--size-sm);
      font-size: var(--font-size-sm);
      color: var(--text-primary);
      background: var(--bg-subtle);
      border-radius: var(--radius-md);
      padding: var(--space-xs);
      gap: var(--space-xs);
    }
    &[data-size='xs'] {
      height: var(--size-xs);
      font-size: var(--font-size-xs);
    }
    &[data-size='sm'] {
      height: var(--size-sm);
      font-size: var(--font-size-sm);
    }
    &[data-size='md'] {
      height: var(--size-md);
      font-size: var(--font-size-md);
    }
    &[data-size='lg'] {
      height: var(--size-lg);
      font-size: var(--font-size-lg);
    }
    &[data-full-width='true'] {
      width: 100%;
    }
    &[data-full-width='true'] &-item {
      flex: 1;
      min-width: 0;
    }
    &[data-variant='solid'] &-indicator {
      background: var(--color);
    }
    &[data-variant='solid'] &-item[data-state='checked'] {
      color: var(--bg-surface);
    }
    &[data-variant='outline'] {
      background: transparent;
      border: var(--border-width) solid var(--border-color);
    }
    &[data-variant='outline'] &-indicator {
      background: var(--bg-surface);
      box-shadow: var(--shadow-sm);
    }
    &[data-variant='outline'] &-item[data-state='checked'] {
      color: var(--text-primary);
    }
    &-item {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding-inline: var(--space-lg);
      cursor: pointer;
      position: relative;
      z-index: 1;
      user-select: none;
      white-space: nowrap;
      height: 100%;
      border-radius: var(--radius-sm);
      &:hover:not([data-state='checked']):not([data-disabled]) {
        color: var(--color);
      }
      &:has(input:focus-visible) {
        outline: var(--border-width) solid var(--color);
      }
      &[data-disabled] {
        opacity: 0.4;
        cursor: not-allowed;
      }
    }
    &[data-fixed-item-width] &-item {
      flex: 0 0 var(--segment-item-width);
      width: var(--segment-item-width);
      min-width: var(--segment-item-width);
      max-width: var(--segment-item-width);
      padding-inline: 0;
    }
    &-item-text {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
    }
    &-indicator {
      position: absolute;
      left: var(--left);
      top: var(--top);
      width: var(--width);
      height: var(--height);
      border-radius: var(--radius-sm);
      transition:
        left 0.2s ease,
        top 0.2s ease,
        width 0.2s ease,
        height 0.2s ease;
      z-index: 0;
      pointer-events: none;
    }
    &[data-disabled] {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }
`)
