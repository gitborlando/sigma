import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

export interface FieldRowProps extends ComponentPropsWithoutRef<'div'> {
  label?: ReactNode
  left?: ReactNode
  right?: ReactNode
  variant?: 'default' | 'header'
  size?: 'xs' | 'sm' | 'md' | 'lg'
}

export const FieldRow = forwardRef<HTMLDivElement, FieldRowProps>(
  (
    {
      label,
      left,
      right,
      children,
      variant = 'default',
      size = 'md',
      className,
      ...rest
    },
    ref,
  ) => (
    <div
      {...rest}
      ref={ref}
      className={cx(cls(), className)}
      data-variant={variant}
      data-size={size}>
      <div className={cls('label')}>{left ?? label}</div>
      {!!(right ?? children) && (
        <div className={cls('right')}>{right ?? children}</div>
      )}
    </div>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-md);
      width: 100%;
      min-width: 0;
      height: var(--size-md);
      font-size: var(--font-size-sm);
    }
    &[data-size='xs'] {
      height: var(--size-xs);
    }
    &[data-size='sm'] {
      height: var(--size-sm);
    }
    &[data-size='md'] {
      height: var(--size-md);
    }
    &[data-size='lg'] {
      height: var(--size-lg);
    }
    &-label {
      display: flex;
      align-items: center;
      min-width: 0;
      color: inherit;
    }
    &-right {
      display: flex;
      align-items: center;
      gap: var(--space-xs);
    }
    &[data-variant='header'] &-label {
      font-size: var(--font-size-sm);
      font-weight: var(--font-weight-heading);
    }
  }
`)
