import { ark, type HTMLArkProps } from '@ark-ui/react/factory'
import { css, cx } from '@emotion/css'
import { forwardRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

type BtnVariant = 'solid' | 'outline' | 'ghost' | 'danger'
type BtnSize = 'xs' | 'sm' | 'md' | 'lg'

export const Btn = forwardRef<
  HTMLButtonElement,
  HTMLArkProps<'button'> & {
    variant?: BtnVariant
    size?: BtnSize
    active?: boolean
    icon?: ReactNode
  }
>(
  (
    {
      className,
      variant = 'ghost',
      size,
      active = false,
      icon,
      children,
      type = 'button',
      ...rest
    },
    ref,
  ) => {
    const isIconOnly = !!icon && !children
    return (
      <ark.button
        {...rest}
        ref={ref}
        type={type}
        data-active={active}
        data-icon-only={isIconOnly || undefined}
        data-size={size ?? (isIconOnly ? 'xs' : 'md')}
        data-variant={variant}
        className={cx(cls(), className)}>
        {icon}
        {children}
      </ark.button>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-sm);
    cursor: pointer;
    border: var(--border-width) solid transparent;
    border-radius: var(--radius-md);
    background: transparent;
    color: inherit;
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease,
      opacity 0.15s ease;

    &[data-size='xs'] {
      height: var(--size-xs);
      padding-inline: var(--space-md);
      font-size: var(--font-size-xs);
    }
    &[data-size='sm'] {
      height: var(--size-sm);
      padding-inline: var(--space-lg);
      font-size: var(--font-size-sm);
    }
    &[data-size='md'] {
      height: var(--size-md);
      padding-inline: var(--space-xl);
      font-size: var(--font-size-lg);
    }
    &[data-size='lg'] {
      height: var(--size-lg);
      padding-inline: var(--space-2xl);
      font-size: var(--font-size-xl);
    }
    &[data-variant='ghost'] {
      &:hover {
        background: var(--bg-hover);
      }
      &[data-active='true'] {
        color: var(--bg-surface);
        background: var(--color);
      }
    }
    &[data-variant='solid'] {
      background: var(--color);
      color: var(--bg-surface);
      &:hover {
        opacity: 0.9;
      }
    }
    &[data-variant='outline'] {
      border-color: var(--border-color);
      &:hover {
        border-color: var(--color);
      }
    }
    &[data-variant='danger'] {
      background: var(--color-danger);
      color: var(--bg-surface);
      &:hover {
        opacity: 0.9;
      }
    }
    &:focus-visible {
      outline: var(--border-width) solid var(--color);
      outline-offset: var(--border-width);
    }
    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
      pointer-events: none;
    }
    &[data-icon-only] {
      padding: 0;
      aspect-ratio: 1;
      flex-shrink: 0;
    }
  }
`)
