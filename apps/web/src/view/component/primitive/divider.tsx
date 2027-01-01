import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithRef } from 'react'
import { classes, withCssVars } from 'src/view/styles/classes'

export interface DividerProps extends ComponentPropsWithRef<'hr'> {
  orientation?: 'horizontal' | 'vertical'
  space?: number
  length?: string | number
}

export const Divider = forwardRef<HTMLHRElement, DividerProps>(
  (
    {
      className,
      orientation = 'horizontal',
      space,
      length = '100%',
      style,
      ...rest
    },
    ref,
  ) => (
    <hr
      {...rest}
      ref={ref}
      data-orientation={orientation}
      className={cx(cls(), className)}
      style={withCssVars(style, {
        '--space': space === undefined ? 'var(--space-sm)' : `${space}px`,
        '--length': typeof length === 'number' ? `${length}px` : length,
      })}
    />
  ),
)

const cls = classes(css`
  @layer local-components {
    flex-shrink: 0;
    border: none;
    background-color: var(--border-subtle);
    &[data-orientation='horizontal'] {
      width: var(--length);
      height: var(--divider-width);
      margin-block: var(--space);
    }
    &[data-orientation='vertical'] {
      width: var(--divider-width);
      height: var(--length);
      margin-inline: var(--space);
    }
  }
`)
