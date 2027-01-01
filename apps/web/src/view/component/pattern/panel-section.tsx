import { Collapsible } from '@ark-ui/react/collapsible'
import { css, cx } from '@emotion/css'
import { ChevronDown } from 'lucide-react'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { classes } from 'src/view/styles/classes'

export type PanelSectionProps = Omit<ComponentPropsWithoutRef<'div'>, 'title'> & {
  title: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  collapsible?: boolean
  defaultOpen?: boolean
  bordered?: boolean
}

export const PanelSection = forwardRef<HTMLDivElement, PanelSectionProps>(
  (
    {
      title,
      icon,
      actions,
      collapsible = false,
      defaultOpen = true,
      bordered = true,
      children,
      className,
      ...rest
    },
    ref,
  ) => (
    <Collapsible.Root
      {...rest}
      ref={ref}
      className={cx(cls(), className)}
      data-bordered={bordered}
      defaultOpen={defaultOpen}
      open={collapsible ? undefined : true}>
      <div className={cls('header')}>
        {collapsible ? (
          <Collapsible.Trigger asChild>
            <Btn size='xs' className={cls('title')}>
              <Lucide icon={ChevronDown} size={13} className={cls('chevron')} />
              {icon}
              {title}
            </Btn>
          </Collapsible.Trigger>
        ) : (
          <span className={cls('title')}>
            {icon}
            {title}
          </span>
        )}
        {actions}
      </div>
      <Collapsible.Content className={cls('content')}>
        {children}
      </Collapsible.Content>
    </Collapsible.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      padding: var(--space-lg) var(--space-xl);
    }
    &[data-bordered='true'] {
      border-top: var(--border-width) solid var(--border-subtle);
    }
    &-header,
    &-title {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: var(--space-xs);
    }
    &-header {
      min-height: var(--space-2xl);
    }
    &-header > &-title {
      margin-inline-end: auto;
      font-weight: var(--font-weight-heading);
      font-size: var(--font-size-control);
      letter-spacing: 0;
      color: var(--text-primary);
    }
    &-header > &-title[aria-expanded] {
      flex: 1;
      height: var(--btn-compact-height);
      justify-content: flex-start;
      gap: var(--control-gap);
      margin-inline: calc(-1 * var(--space-md));
      padding-inline: var(--space-md);
    }
    &-chevron {
      color: var(--text-secondary);
    }
    &-content {
      margin-top: 7px;
      &:empty {
        display: none;
      }
    }
    &-title[aria-expanded='false'] &-chevron {
      transform: rotate(-90deg);
    }
  }
`)
