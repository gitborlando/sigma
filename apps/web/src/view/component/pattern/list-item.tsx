import { css, cx } from '@emotion/css'
import { Check } from 'lucide-react'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { FieldRow } from 'src/view/component/pattern/field-row'
import { classes } from 'src/view/styles/classes'

export interface ListItemProps extends ComponentPropsWithoutRef<'div'> {
  label: ReactNode
  icon?: ReactNode
  reserveIconSpace?: boolean
  hoverable?: boolean
  disabled?: boolean
  checked?: boolean
  onChecked?: (value: boolean) => void
  trailing?: ReactNode
}

export const ListItem = forwardRef<HTMLDivElement, ListItemProps>(
  (
    {
      label,
      icon,
      reserveIconSpace = true,
      hoverable = true,
      disabled = false,
      checked,
      onChecked,
      trailing,
      children,
      className,
      onClick,
      ...rest
    },
    ref,
  ) => {
    const checkable = checked !== undefined && onChecked !== undefined

    return (
      <FieldRow
        {...rest}
        ref={ref}
        className={cx(cls(), className)}
        data-hoverable={hoverable}
        data-disabled={disabled}
        data-checked={checked}
        aria-disabled={disabled || undefined}
        onClick={(event) => {
          if (disabled) {
            event.preventDefault()
            event.stopPropagation()
            return
          }
          onClick?.(event)
          if (!event.defaultPrevented) onChecked?.(!checked)
        }}
        left={
          <span className={cls('label')}>
            {(reserveIconSpace || icon || checkable) && (
              <span className={cls('icon')}>
                {checkable ? checked && <Check /> : icon}
              </span>
            )}
            <span className={cls('text')}>{label}</span>
          </span>
        }
        right={trailing ?? children}
      />
    )
  },
)

const cls = classes(css`
  @layer local-components {
    & {
      min-height: var(--row-height);
      height: var(--row-height);
      padding-inline: var(--space-sm) var(--space-md);
      border-radius: var(--radius-sm);
      cursor: pointer;
      color: var(--text-primary);
    }
    &[data-disabled='true'] {
      opacity: 0.5;
      cursor: not-allowed;
    }
    &:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring);
    }
    &[data-checked='true'] {
      color: var(--accent-strong);
    }
    &[data-hoverable='true']:not([data-disabled='true']):hover {
      color: var(--accent-strong);
      background: var(--accent-soft);
    }
    &-label {
      display: flex;
      width: 100%;
      align-items: center;
      gap: var(--space-xs);
      min-width: 0;
      max-width: 100%;
      line-height: 1.4;
      color: inherit;
    }
    &-text {
      line-height: 1.4;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: inherit;
    }
    &-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--icon-size-sm);
      height: var(--icon-size-sm);
      flex-shrink: 0;
      color: inherit;
      & > svg {
        width: var(--icon-size-sm);
        height: var(--icon-size-sm);
      }
    }
    &[data-checked='true'] &-icon {
      color: var(--accent-strong);
    }
    &[data-hoverable='true']:not([data-disabled='true']):hover &-icon {
      color: inherit;
    }
  }
`)
