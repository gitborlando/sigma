import { Switch as ArkSwitch } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { classes } from 'src/view/styles/classes'

export interface SwitchProps extends Omit<
  ComponentPropsWithoutRef<typeof ArkSwitch.Root>,
  'onChange' | 'children' | 'onCheckedChange' | 'label'
> {
  label?: ReactNode
  size?: 'xs' | 'sm' | 'md' | 'lg'
  onChange?: (checked: boolean) => void
}

export const Switch = forwardRef<HTMLLabelElement, SwitchProps>(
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
    <ArkSwitch.Root
      {...rest}
      ref={ref}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={({ checked }) => onChange?.(checked)}
      disabled={disabled}
      className={cx(cls(), className)}
      data-size={size}>
      <ArkSwitch.Control className={cls('control')}>
        <ArkSwitch.Thumb className={cls('thumb')} />
      </ArkSwitch.Control>
      {label != null && <ArkSwitch.Label>{label}</ArkSwitch.Label>}
      <ArkSwitch.HiddenInput />
    </ArkSwitch.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      --switch-height: var(--size-sm);
      display: inline-flex;
      align-items: center;
      gap: var(--space-sm);
      color: var(--text-primary);
      font-size: var(--font-size-sm);
      cursor: pointer;
    }
    &[data-size='xs'] {
      --switch-height: var(--size-xs);
    }
    &[data-size='sm'] {
      --switch-height: var(--size-sm);
    }
    &[data-size='md'] {
      --switch-height: var(--size-md);
    }
    &[data-size='lg'] {
      --switch-height: var(--size-lg);
    }
    &-control {
      display: inline-flex;
      align-items: center;
      width: calc(var(--switch-height) + var(--space-lg));
      height: calc(var(--switch-height) - var(--space-md));
      padding: calc(var(--space-xs) / 2);
      border-radius: var(--size-lg);
      background: var(--bg-hover);
      transition: background 0.15s ease;
      &[data-state='checked'] {
        background: var(--color);
      }
      &[data-focus-visible] {
        outline: var(--border-width) solid var(--color);
        outline-offset: var(--space-xs);
      }
    }
    &-thumb {
      width: calc(var(--switch-height) - var(--space-md) - var(--space-xs));
      height: calc(var(--switch-height) - var(--space-md) - var(--space-xs));
      border-radius: 50%;
      background: var(--bg-surface);
      box-shadow: var(--shadow-sm);
      transition: transform 0.15s ease;
      &[data-state='checked'] {
        transform: translateX(calc(var(--space-lg) + var(--space-md)));
      }
    }
    &[data-disabled] {
      opacity: 0.4;
      cursor: not-allowed;
    }
  }
`)
