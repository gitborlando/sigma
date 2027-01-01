import { createToaster, Toast, Toaster } from '@ark-ui/react/toast'
import { css, cx } from '@emotion/css'
import { X } from 'lucide-react'
import {
  forwardRef,
  useLayoutEffect,
  useState,
  type ComponentPropsWithoutRef,
} from 'react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { classes } from 'src/view/styles/classes'

type Notice = { type: 'info' | 'success' | 'error'; title: string }
const notify = (type: Notice['type']) => (title: string) => {
  document.dispatchEvent(
    new CustomEvent<Notice>('sigma:toast', { detail: { type, title } }),
  )
}

export const toast = {
  info: notify('info'),
  success: notify('success'),
  error: notify('error'),
}

type AppToasterProps = Omit<
  ComponentPropsWithoutRef<typeof Toaster>,
  'children' | 'toaster'
> & { closeLabel?: string }

export const AppToaster = forwardRef<HTMLDivElement, AppToasterProps>(
  ({ className, closeLabel = 'Close', style, ...rest }, ref) => {
    const [toaster] = useState(() =>
      createToaster({
        placement: 'bottom',
        offsets: { bottom: '96px', top: '16px', left: '16px', right: '16px' },
        overlap: false,
      }),
    )
    useLayoutEffect(() => {
      const show = (event: Event) => {
        if (event instanceof CustomEvent) toaster.create(event.detail)
      }
      document.addEventListener('sigma:toast', show)
      return () => document.removeEventListener('sigma:toast', show)
    }, [toaster])

    return (
      <Toaster
        {...rest}
        ref={ref}
        toaster={toaster}
        style={{ zIndex: 'var(--z-toast)', ...style }}
        className={cx(cls(), className)}>
        {({ title, type }) => (
          <Toast.Root className={cls('notice')} data-tone={type}>
            <Toast.Title>{title}</Toast.Title>
            <Toast.CloseTrigger asChild>
              <Btn size='xs' aria-label={closeLabel} icon={<Lucide icon={X} />} />
            </Toast.CloseTrigger>
          </Toast.Root>
        )}
      </Toaster>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    &-notice {
      @media (prefers-reduced-motion: no-preference) {
        transition:
          transform 180ms ease-out,
          opacity 150ms ease-out;
      }
      width: min(var(--island-width), calc(100vw - 2 * var(--island-gap)));
      transform: translateY(var(--y)) scale(var(--scale, 1));
      opacity: var(--opacity);
      z-index: var(--z-index);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-md);
      padding: var(--space-md) var(--space-xl);
      background: var(--bg-surface);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-popup);
      color: var(--accent-strong);
      overflow-wrap: anywhere;
      &[data-tone='success'] {
        color: var(--positive);
      }
      &[data-tone='error'] {
        color: var(--danger);
      }
    }
  }
`)
