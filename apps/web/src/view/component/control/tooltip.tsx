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
      gap: 12px;
      padding: 5px 9px;
      background: var(--bg-tooltip);
      color: var(--bg-surface);
      font-size: var(--font-size-sm);
      font-weight: 480;
      border-radius: var(--radius-control-sm);
      box-shadow: var(--shadow-tooltip);
      z-index: var(--z-tooltip);
    }
    &[hidden] {
      display: none;
    }
    &-positioner {
      z-index: var(--z-tooltip);
    }
  }
`)
