import { Portal, Select as ArkSelect, createListCollection } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { Check, ChevronDown } from 'lucide-react'
import { forwardRef, useMemo, type ComponentPropsWithoutRef } from 'react'
import { DropdownShield } from 'src/view/component/utils/dropdown-shield'
import { classes } from 'src/view/styles/classes'

export type SelectOptionItem = { label: string; value: string; disabled?: boolean }

export interface SelectProps extends Omit<
  ComponentPropsWithoutRef<'div'>,
  'defaultValue' | 'onChange' | 'onSelect'
> {
  options: SelectOptionItem[]
  value?: string
  defaultValue?: string
  placeholder?: string
  disabled?: boolean
  portalled?: boolean
  size?: 'xs' | 'sm' | 'md' | 'lg'
  onChange?: (value: string) => void
}

export const Select = forwardRef<HTMLDivElement, SelectProps>(
  (
    {
      className,
      options,
      value,
      defaultValue,
      placeholder,
      disabled,
      portalled = true,
      size = 'sm',
      onChange,
      ...rest
    },
    ref,
  ) => {
    const collection = useMemo(
      () => createListCollection({ items: options }),
      [options],
    )

    return (
      <ArkSelect.Root
        {...rest}
        ref={ref}
        collection={collection}
        value={value === undefined ? undefined : [value]}
        defaultValue={defaultValue === undefined ? undefined : [defaultValue]}
        disabled={disabled}
        positioning={{
          placement: 'bottom-start',
          strategy: 'fixed',
          gutter: 6,
          sameWidth: true,
          fitViewport: true,
          flip: true,
          slide: true,
          overflowPadding: 8,
        }}
        onValueChange={({ value }) => {
          if (value[0] !== undefined) onChange?.(value[0])
        }}
        className={cx(cls(), className)}
        data-size={size}>
        <ArkSelect.Control>
          <ArkSelect.Trigger className={cls('trigger')}>
            <ArkSelect.ValueText placeholder={placeholder} />
            <ArkSelect.Indicator className={cls('indicator')}>
              <ChevronDown className={cls('icon')} />
            </ArkSelect.Indicator>
          </ArkSelect.Trigger>
        </ArkSelect.Control>
        <ArkSelect.HiddenSelect />
        <Portal disabled={!portalled}>
          <ArkSelect.Context>
            {({ open }) => open && <DropdownShield />}
          </ArkSelect.Context>
          <ArkSelect.Positioner className={cls('positioner')}>
            <ArkSelect.Content className={cls('content')}>
              {options.map((option) => (
                <ArkSelect.Item
                  item={option}
                  key={option.value}
                  className={cls('item')}>
                  <ArkSelect.ItemText>{option.label}</ArkSelect.ItemText>
                  <ArkSelect.ItemIndicator className={cls('item-indicator')}>
                    <Check className={cls('icon')} />
                  </ArkSelect.ItemIndicator>
                </ArkSelect.Item>
              ))}
            </ArkSelect.Content>
          </ArkSelect.Positioner>
        </Portal>
      </ArkSelect.Root>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    & {
      width: 100%;
      min-width: 0;
      --select-height: var(--size-sm);
    }
    &[data-size='xs'] {
      --select-height: var(--size-xs);
    }
    &[data-size='md'] {
      --select-height: var(--size-md);
    }
    &[data-size='lg'] {
      --select-height: var(--size-lg);
    }
    &-trigger {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      width: 100%;
      height: var(--select-height);
      padding-inline: var(--space-md) var(--space-sm);
      border: none;
      outline: none;
      color: var(--text-primary);
      background: var(--bg-subtle);
      font-size: var(--font-size-sm);
      text-align: left;
      cursor: pointer;
      border-radius: var(--radius-md);
      &:focus-visible,
      &[data-state='open'] {
        background: var(--bg-surface);
        box-shadow: var(--focus-ring);
      }
      &[data-disabled] {
        opacity: 0.4;
        cursor: not-allowed;
      }
    }
    &-indicator {
      display: inline-flex;
      transition: rotate 0.15s ease;
      &[data-state='open'] {
        rotate: 180deg;
      }
    }
    &-icon {
      width: var(--icon-size-sm);
      height: var(--icon-size-sm);
    }
    &-positioner {
      z-index: var(--z-dropdown);
    }
    &-content {
      position: relative;
      z-index: var(--z-dropdown);
      width: 100%;
      max-height: var(--available-height);
      padding: var(--space-sm);
      overflow-y: auto;
      outline: none;
      background: var(--bg-surface);
      color: var(--text-primary);
      box-shadow: var(--shadow-popup);
      border-radius: var(--radius-lg);
      overscroll-behavior: contain;
    }
    &-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-md);
      height: var(--row-height);
      padding-inline: var(--space-md);
      border-radius: var(--radius-sm);
      outline: none;
      font-size: var(--font-size-sm);
      cursor: pointer;
      &[data-state='checked'] {
        color: var(--accent-strong);
        font-weight: var(--font-weight-heading);
      }
      &[data-highlighted] {
        color: var(--accent-strong);
        background: var(--accent-soft);
      }
      &[data-disabled] {
        opacity: 0.4;
        cursor: not-allowed;
      }
    }
    &-item-indicator {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--accent-strong);
      &[data-state='unchecked'] {
        display: none;
      }
    }
    &-item[data-highlighted] &-item-indicator {
      color: inherit;
    }
  }
`)
