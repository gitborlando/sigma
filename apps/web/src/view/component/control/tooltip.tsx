import { Portal, Tooltip as ArkTooltip, type TooltipRootProps } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Kbd } from 'src/view/component/primitive/kbd'
import { mergeRefs } from 'src/view/component/utils/merge-refs'
import { classes } from 'src/view/styles/classes'

export interface TooltipProps extends Omit<
  ComponentPropsWithoutRef<typeof ArkTooltip.Trigger>,
  'content'
> {
  content: ReactNode
  shortcut?: string[]
  placement?: NonNullable<TooltipRootProps['positioning']>['placement']
  openDelay?: number
  closeDelay?: number
  disabled?: boolean
  children: ReactNode
}

export const Tooltip = forwardRef<HTMLElement, TooltipProps>(
  (
    {
      content,
      shortcut,
      placement = 'top',
      openDelay = 400,
      closeDelay = 0,
      disabled,
      children,
      className,
      ...rest
    },
    ref,
  ) => (
    <ArkTooltip.Root
      disabled={disabled}
      openDelay={openDelay}
      closeDelay={closeDelay}
      positioning={{ placement }}>
      <ArkTooltip.Trigger {...rest} ref={mergeRefs(ref)} asChild>
        {children}
      </ArkTooltip.Trigger>
      <Portal>
        <ArkTooltip.Positioner className={cls('positioner')}>
          <ArkTooltip.Content className={cx(cls(), className)}>
            {content}
            {shortcut && <Kbd keys={shortcut} />}
          </ArkTooltip.Content>
        </ArkTooltip.Positioner>
      </Portal>
    </ArkTooltip.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding: var(--space-sm) var(--space-md);
      background: var(--bg-surface);
      color: var(--text-primary);
      font-size: var(--font-size-sm);
      border-radius: var(--radius-sm);
      box-shadow: var(--shadow-md);
      z-index: var(--z-tooltip);
    }
    &-positioner {
      z-index: var(--z-tooltip);
    }
  }
`)
