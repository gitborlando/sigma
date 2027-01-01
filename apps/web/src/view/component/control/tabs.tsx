import { Tabs as ArkTabs } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

export { ArkTabs as TabsPrimitives }

export interface TabsProps extends Omit<
  ComponentPropsWithoutRef<typeof ArkTabs.Root>,
  'onChange' | 'onValueChange' | 'children'
> {
  items: {
    value: string
    label: ReactNode
    content: ReactNode
    disabled?: boolean
  }[]
  onChange?: (value: string) => void
  size?: 'xs' | 'sm' | 'md' | 'lg'
}

export const Tabs = forwardRef<HTMLDivElement, TabsProps>(
  (
    { items, value, defaultValue, onChange, size = 'sm', className, ...rest },
    ref,
  ) => (
    <ArkTabs.Root
      {...rest}
      ref={ref}
      value={value}
      defaultValue={defaultValue ?? items[0]?.value}
      onValueChange={({ value }) => onChange?.(value)}
      className={cx(cls(), className)}
      data-size={size}>
      <ArkTabs.List className={cls('list')}>
        {items.map((item) => (
          <ArkTabs.Trigger
            key={item.value}
            value={item.value}
            disabled={item.disabled}
            className={cls('trigger')}>
            {item.label}
          </ArkTabs.Trigger>
        ))}
        <ArkTabs.Indicator className={cls('indicator')} />
      </ArkTabs.List>
      {items.map((item) => (
        <ArkTabs.Content
          key={item.value}
          value={item.value}
          className={cls('content')}>
          {item.content}
        </ArkTabs.Content>
      ))}
    </ArkTabs.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      --tabs-height: var(--size-sm);
      width: 100%;
      color: var(--text-primary);
    }
    &[data-size='xs'] {
      --tabs-height: var(--size-xs);
    }
    &[data-size='sm'] {
      --tabs-height: var(--size-sm);
    }
    &[data-size='md'] {
      --tabs-height: var(--size-md);
    }
    &[data-size='lg'] {
      --tabs-height: var(--size-lg);
    }
    &-list {
      position: relative;
      display: flex;
      border-bottom: var(--border-width) solid var(--border-subtle);
    }
    &-trigger {
      height: var(--tabs-height);
      padding-inline: var(--space-lg);
      border: none;
      background: transparent;
      color: var(--text-secondary);
      font-size: var(--font-size-sm);
      cursor: pointer;
      &[data-selected] {
        color: var(--accent-strong);
        background: var(--accent-soft);
        border-radius: var(--radius-sm);
      }
      &[data-disabled] {
        opacity: 0.4;
        cursor: not-allowed;
      }
      &:focus-visible {
        outline: none;
        box-shadow: var(--focus-ring);
      }
    }
    &-indicator {
      bottom: 0;
      height: var(--border-width);
      width: var(--width);
      background: var(--accent);
      transition:
        left 0.15s ease,
        width 0.15s ease;
    }
    &-content {
      padding-block: var(--space-lg);
      &[hidden] {
        display: none;
      }
    }
  }
`)
