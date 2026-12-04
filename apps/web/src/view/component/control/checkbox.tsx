import { Checkbox as ArkCheckbox } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { Check, Minus } from 'lucide-react'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

export interface CheckboxProps extends Omit<
  ComponentPropsWithoutRef<typeof ArkCheckbox.Root>,
  'onChange' | 'onCheckedChange' | 'children'
> {
  label?: ReactNode
  size?: 'xs' | 'sm' | 'md' | 'lg'
  onChange?: (checked: boolean) => void
}

export const Checkbox = forwardRef<HTMLLabelElement, CheckboxProps>(
  (
    {
      checked,
      defaultChecked,
      onChange,
      label,
      size = 'sm',
      disabled,
      className,
      ...rest
    },
    ref,
  ) => (
    <ArkCheckbox.Root
      {...rest}
      ref={ref}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={({ checked }) => onChange?.(checked === true)}
      disabled={disabled}
      className={cx(cls(), className)}
      data-size={size}>
      <ArkCheckbox.Control className={cls('control')}>
        <ArkCheckbox.Indicator className={cls('indicator')}>
          <Check />
        </ArkCheckbox.Indicator>
        <ArkCheckbox.Indicator indeterminate className={cls('indicator')}>
          <Minus />
        </ArkCheckbox.Indicator>
      </ArkCheckbox.Control>
      {label != null && <ArkCheckbox.Label>{label}</ArkCheckbox.Label>}
      <ArkCheckbox.HiddenInput />
    </ArkCheckbox.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      --checkbox-size: calc(var(--size-sm) - var(--space-md));
      display: inline-flex;
      align-items: center;
      gap: var(--space-sm);
      font-size: var(--font-size-sm);
      color: var(--text-primary);
      cursor: pointer;
    }
    &[data-size='xs'] {
      --checkbox-size: calc(var(--size-xs) - var(--space-md));
    }
    &[data-size='sm'] {
      --checkbox-size: calc(var(--size-sm) - var(--space-md));
    }
    &[data-size='md'] {
      --checkbox-size: calc(var(--size-md) - var(--space-md));
    }
    &[data-size='lg'] {
      --checkbox-size: calc(var(--size-lg) - var(--space-md));
    }
    &-control {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--checkbox-size);
      height: var(--checkbox-size);
      border: var(--border-width) solid var(--border-color);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      &[data-state='checked'],
      &[data-state='indeterminate'] {
        background: var(--color);
        border-color: var(--color);
        color: var(--bg-surface);
      }
      &[data-focus-visible] {
        outline: var(--border-width) solid var(--color);
        outline-offset: var(--space-xs);
      }
    }
    &-indicator {
      display: inline-flex;
      &[hidden] {
        display: none;
      }
      & > svg {
        width: var(--icon-size-sm);
        height: var(--icon-size-sm);
      }
    }
    &[data-disabled] {
      opacity: 0.4;
      cursor: not-allowed;
    }
  }
`)
