import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

export type IslandProps = ComponentPropsWithoutRef<'div'> & {
  variant?: 'rail' | 'bar'
  tone?: 'light' | 'dark'
  elevation?: 'island' | 'popup'
  header?: ReactNode
  footer?: ReactNode
}

export const Island = forwardRef<HTMLDivElement, IslandProps>(
  (
    {
      tone = 'light',
      variant,
      elevation = 'island',
      header,
      footer,
      className,
      children,
      ...rest
    },
    ref,
  ) => (
    <div
      {...rest}
      ref={ref}
      className={cx(cls(), className)}
      data-tone={tone}
      data-variant={variant}
      data-elevation={elevation}>
      {header != null && <div className={cls('header')}>{header}</div>}
      <div className={cls('body')}>{children}</div>
      {footer != null && <div className={cls('footer')}>{footer}</div>}
    </div>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      display: flex;
      flex-direction: column;
      width: auto;
      max-width: 100%;
      background: var(--bg-surface);
      color: var(--text-primary);
      border-radius: var(--radius-island);
      box-shadow: var(--shadow-island);
      --island-border: var(--border-subtle);
    }
    &[data-variant='rail'] {
      width: var(--island-width);
    }
    &[data-variant='bar'] {
      width: fit-content;
      flex-direction: row;
      align-items: center;
    }
    &[data-variant='bar'] > &-body {
      display: flex;
      align-items: center;
      gap: var(--space-xs);
      padding: var(--space-sm);
    }
    &[data-tone='dark'] {
      background: var(--bg-dock);
      color: var(--text-on-dock);
      box-shadow: var(--shadow-dock);
      --island-border: var(--border-dock);
    }
    &[data-elevation='popup'] {
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-popup);
    }
    &-body {
      min-height: 0;
      flex: 1;
    }
    &-header,
    &-footer {
      display: flex;
      align-items: center;
      padding-inline: var(--space-xl);
      flex: none;
    }
    &-header {
      min-height: var(--island-head-height);
      border-bottom: var(--border-width) solid var(--island-border);
    }
    &-footer {
      padding-block: var(--space-md);
      border-top: var(--border-width) solid var(--island-border);
    }
  }
`)
