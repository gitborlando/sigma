import { Dialog as ArkDialog, Portal, type DialogRootProps } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

export type DialogProps = Omit<ComponentPropsWithoutRef<'div'>, 'title'> &
  Pick<
    DialogRootProps,
    'open' | 'initialFocusEl' | 'lazyMount' | 'unmountOnExit'
  > & { title: ReactNode; onOpenChange?: (open: boolean) => void }

export const Dialog = forwardRef<HTMLDivElement, DialogProps>(
  (
    {
      open,
      onOpenChange,
      title,
      initialFocusEl,
      lazyMount,
      unmountOnExit,
      children,
      className,
      ...rest
    },
    ref,
  ) => (
    <ArkDialog.Root
      open={open}
      onOpenChange={({ open }) => onOpenChange?.(open)}
      initialFocusEl={initialFocusEl}
      lazyMount={lazyMount}
      unmountOnExit={unmountOnExit}>
      <Portal>
        <ArkDialog.Backdrop className={cls('backdrop')} />
        <ArkDialog.Positioner className={cls('positioner')}>
          <ArkDialog.Content
            {...rest}
            ref={ref}
            className={cx(cls('content'), className)}>
            <ArkDialog.Title>{title}</ArkDialog.Title>
            {children}
          </ArkDialog.Content>
        </ArkDialog.Positioner>
      </Portal>
    </ArkDialog.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    &-backdrop {
      position: fixed;
      inset: 0;
      z-index: var(--z-popover);
      background: var(--bg-scrim);
    }
    &-positioner {
      position: fixed;
      inset: 0;
      z-index: var(--z-popover);
      display: grid;
      align-items: start;
      justify-items: center;
      padding: max(var(--space-2xl), 12vh) var(--space-xl) var(--space-xl);
    }
    &-content {
      display: grid;
      max-width: 100%;
      gap: var(--space-md);
      padding: var(--space-xl);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
      box-shadow: var(--shadow-md);
      & [data-part='title'] {
        margin: 0;
        font-size: var(--font-size-lg);
      }
    }
  }
`)
