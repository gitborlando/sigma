import { Portal, Popover as ArkPopover, type PopoverRootProps } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

export { ArkPopover as PopoverPrimitives }

export interface PopoverProps extends Omit<
  ComponentPropsWithoutRef<typeof ArkPopover.Content>,
  'children'
> {
  trigger: ReactNode
  children: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  placement?: NonNullable<PopoverRootProps['positioning']>['placement']
  gutter?: number
}

export const Popover = forwardRef<HTMLDivElement, PopoverProps>(
  (
    {
      trigger,
      children,
      open,
      defaultOpen,
      onOpenChange,
      placement = 'bottom',
      gutter = 6,
      className,
      ...rest
    },
    ref,
  ) => (
    <ArkPopover.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={({ open }) => onOpenChange?.(open)}
      positioning={{ placement, gutter }}>
      <ArkPopover.Trigger asChild>{trigger}</ArkPopover.Trigger>
      <Portal>
        <ArkPopover.Positioner className={cls('positioner')}>
          <ArkPopover.Content {...rest} ref={ref} className={cx(cls(), className)}>
            {children}
          </ArkPopover.Content>
        </ArkPopover.Positioner>
      </Portal>
    </ArkPopover.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      padding: var(--space-lg);
      background: var(--bg-surface);
      color: var(--text-primary);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-popup);
      outline: none;
      z-index: var(--z-popover);
    }
    &-positioner {
      z-index: var(--z-popover);
    }
  }
`)
