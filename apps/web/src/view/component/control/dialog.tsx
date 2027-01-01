import { Dialog as ArkDialog, Portal, type DialogRootProps } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { X } from 'lucide-react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

export type DialogProps = Omit<ComponentPropsWithoutRef<'div'>, 'title'> &
  Pick<
    DialogRootProps,
    'open' | 'initialFocusEl' | 'lazyMount' | 'unmountOnExit'
  > & {
    title: ReactNode
    closeLabel?: string
    onOpenChange?: (open: boolean) => void
  }

export const Dialog = forwardRef<HTMLDivElement, DialogProps>(
  (
    {
      open,
      onOpenChange,
      title,
      closeLabel = 'Close',
      initialFocusEl,
      lazyMount = true,
      unmountOnExit = true,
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
            <ArkDialog.CloseTrigger asChild>
              <Btn
                className={cls('close')}
                aria-label={closeLabel}
                icon={<Lucide icon={X} />}
              />
            </ArkDialog.CloseTrigger>
          </ArkDialog.Content>
        </ArkDialog.Positioner>
      </Portal>
    </ArkDialog.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    &-backdrop[hidden],
    &-positioner[hidden],
    &-content[hidden] {
      display: none;
    }
    &-backdrop {
      position: fixed;
      inset: 0;
      z-index: var(--z-dialog);
      background: var(--bg-scrim);
    }
    &-positioner {
      position: fixed;
      inset: 0;
      z-index: var(--z-dialog);
      display: grid;
      align-items: start;
      justify-items: center;
      padding: max(var(--space-2xl), 12vh) var(--space-xl) var(--space-xl);
    }
    &-close {
      position: absolute;
      top: var(--space-xl);
      right: var(--space-xl);
    }
    &-content {
      position: relative;
      display: grid;
      max-width: 100%;
      gap: var(--space-md);
      padding: var(--space-2xl);
      border-radius: var(--radius-lg);
      background: var(--bg-surface);
      box-shadow: var(--shadow-popup);
      & [data-part='title'] {
        padding-inline-end: var(--size-sm);
        margin: 0;
        font-size: var(--font-size-xl);
        font-weight: var(--font-weight-heading);
      }
    }
  }
`)
