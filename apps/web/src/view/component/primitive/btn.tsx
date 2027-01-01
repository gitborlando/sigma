import { ark, type HTMLArkProps } from '@ark-ui/react/factory'
import { css, cx } from '@emotion/css'
import { forwardRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

type BtnVariant = 'solid' | 'soft' | 'outline' | 'ghost' | 'danger'
type BtnSize = 'xs' | 'sm' | 'md' | 'lg'

export const Btn = forwardRef<
  HTMLButtonElement,
  HTMLArkProps<'button'> & {
    variant?: BtnVariant
    tone?: 'light' | 'dark'
    size?: BtnSize
    active?: boolean
    icon?: ReactNode
  }
>(
  (
    {
      className,
      variant = 'ghost',
      tone = 'light',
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
        data-tone={tone}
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
    border: none;
    border-radius: var(--radius-md);
    background: transparent;
    color: inherit;
    white-space: nowrap;
    font-weight: var(--font-weight-semibold);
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
      font-weight: var(--font-weight-medium);
    }
    &[data-size='md'] {
      height: var(--btn-md-height);
      padding-inline: var(--btn-padding);
      gap: var(--control-gap);
      font-size: var(--font-size-control);
    }
    &[data-size='lg'] {
      height: var(--size-lg);
      padding-inline: var(--space-2xl);
      font-size: var(--font-size-xl);
    }
    &[data-tone='dark'] {
      --bg-subtle: var(--bg-dock-hover);
      --accent-soft: var(--bg-dock-active);
      --border-strong: var(--border-dock);
      color: var(--text-on-dock);
    }
    &[data-variant='ghost'],
    &[data-variant='outline'],
    &[data-variant='danger'] {
      &:hover {
        background: var(--bg-subtle);
      }
    }
    &[data-variant='ghost'][data-active='true'],
    &[data-variant='soft'] {
      color: var(--accent-strong);
      background: var(--accent-soft);
      &[data-tone='dark'] {
        color: var(--text-on-dock);
      }
    }
    &[data-variant='solid'] {
      background: var(--accent);
      color: var(--bg-surface);
      &:hover {
        background: var(--accent-strong);
      }
    }
    &[data-variant='outline'] {
      border: var(--border-width) solid var(--border-strong);
    }
    &[data-variant='danger'] {
      background: var(--danger-soft);
      color: var(--danger);
    }
    &:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring);
    }
    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
      pointer-events: none;
    }
    &[data-icon-only] {
      padding: 0;
      border-radius: var(--radius-sm);
      aspect-ratio: 1;
      flex-shrink: 0;
    }
  }
`)
