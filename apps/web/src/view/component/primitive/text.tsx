import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithRef } from 'react'
import { classes } from 'src/view/styles/classes'

export type TextProps = ComponentPropsWithRef<'span'> & {
  variant?: 'label' | 'head' | 'common'
  tone?:
    | 'primary'
    | 'body'
    | 'secondary'
    | 'muted'
    | 'accent'
    | 'positive'
    | 'danger'
  truncate?: boolean
}

export const Text = forwardRef<HTMLSpanElement, TextProps>(
  ({ className, variant = 'label', tone = 'primary', truncate, ...rest }, ref) => (
    <span
      {...rest}
      ref={ref}
      className={cx('text', cls(), className)}
      data-variant={variant}
      data-tone={tone}
      data-truncate={truncate || undefined}
    />
  ),
)

const cls = classes(css`
  @layer local-components {
    display: inline-flex;
    align-items: center;
    font-size: var(--font-size-sm);
    &[data-variant='head'] {
      font-weight: var(--font-weight-heading);
      line-height: var(--line-height-head);
    }
    &[data-variant='common'] {
      font-size: var(--font-size-md);
    }
    &[data-tone='primary'] {
      color: var(--text-primary);
    }
    &[data-tone='secondary'] {
      color: var(--text-secondary);
    }
    &[data-tone='muted'] {
      color: var(--text-muted);
    }
    &[data-tone='body'] {
      color: var(--text-body);
    }
    &[data-tone='accent'] {
      color: var(--accent);
    }
    &[data-tone='positive'] {
      color: var(--positive);
    }
    &[data-tone='danger'] {
      color: var(--danger);
    }
    &[data-truncate] {
      display: block;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
`)
