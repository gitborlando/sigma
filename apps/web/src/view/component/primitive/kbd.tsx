import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithRef } from 'react'
import { classes } from 'src/view/styles/classes'

export interface KbdProps extends ComponentPropsWithRef<'kbd'> {
  keys?: string | string[]
  separator?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
}

export const Kbd = forwardRef<HTMLElement, KbdProps>(
  ({ className, keys, separator = '+', size = 'xs', children, ...rest }, ref) => {
    const keyList = Array.isArray(keys)
      ? keys
      : (keys?.split(/[+\-]/).map((key) => key.trim()) ?? [])

    return (
      <kbd {...rest} ref={ref} className={cx(cls(), className)} data-size={size}>
        {children ??
          keyList.map((key, index) => (
            <span key={index}>
              <span className={cls('key')}>{key}</span>
              {index < keyList.length - 1 && (
                <span className={cls('separator')}>{separator}</span>
              )}
            </span>
          ))}
      </kbd>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    --kbd-size: var(--size-xs);
    --kbd-font-size: var(--font-size-xs);
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
    font-family: inherit;
    &[data-size='sm'] {
      --kbd-size: var(--size-sm);
      --kbd-font-size: var(--font-size-sm);
    }
    &[data-size='md'] {
      --kbd-size: var(--size-md);
      --kbd-font-size: var(--font-size-md);
    }
    &[data-size='lg'] {
      --kbd-size: var(--size-lg);
      --kbd-font-size: var(--font-size-lg);
    }
    &-key {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: var(--kbd-size);
      min-width: var(--kbd-size);
      padding-inline: var(--space-sm);
      background-color: var(--bg-subtle);
      border: var(--border-width) solid var(--border-color);
      border-radius: var(--radius-sm);
      box-shadow: var(--shadow-sm);
      font-size: var(--kbd-font-size);
      font-weight: 500;
      line-height: 1;
      color: var(--text-primary);
      text-transform: lowercase;
    }
    &-separator {
      color: var(--text-muted);
      font-size: var(--font-size-sm);
      user-select: none;
    }
  }
`)
