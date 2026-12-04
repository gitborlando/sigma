import { Check } from 'lucide-react'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'

export const BalanceItem = forwardRef<
  HTMLDivElement,
  ComponentPropsWithRef<'div'> & { left: ReactNode; right: ReactNode }
>(({ className, children, left, right, ...rest }, ref) => {
  return (
    <G
      horizontal='auto auto'
      center
      gap={8}
      className={cx(balanceItemCls(), className)}
      {...rest}
      ref={ref}>
      <G>{left}</G>
      <G>{right}</G>
    </G>
  )
})

export interface CommonBalanceItemProps extends ComponentPropsWithRef<'div'> {
  label: string
  icon?: ReactNode
  isHeader?: boolean
}

export const CommonBalanceItem = forwardRef<HTMLDivElement, CommonBalanceItemProps>(
  ({ className, label, icon, children, isHeader = false, ...rest }, ref) => {
    return (
      <BalanceItem
        className={className}
        {...rest}
        ref={ref}
        left={
          <Text className={cx(isHeader && commonBalanceItemCls('label-header'))}>
            {label}
          </Text>
        }
        right={children}
      />
    )
  },
)

export interface OptionBalanceItemProps extends ComponentPropsWithRef<'div'> {
  label: string
  icon?: ReactNode
  reserveIconSpace?: boolean
  needHoverStyle?: boolean
  disabled?: boolean
  checked?: boolean
  onChecked?: (value: boolean) => void
}

export const OptionBalanceItem = forwardRef<HTMLDivElement, OptionBalanceItemProps>(
  (
    {
      className,
      label,
      icon,
      reserveIconSpace = true,
      needHoverStyle = true,
      disabled = false,
      checked,
      onChecked,
      onClick,
      children,
      ...rest
    },
    ref,
  ) => {
    const isCheckableItem = checked !== undefined && onChecked !== undefined
    if (isCheckableItem) {
      icon = checked ? (
        <Lucide
          icon={Check}
          size={16}
          className={optionBalanceItemCls('icon-checked')}
        />
      ) : null
    }

    const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
      onClick?.(e)
      onChecked?.(!checked)
    }

    return (
      <BalanceItem
        {...rest}
        className={cx(
          optionBalanceItemCls(),
          needHoverStyle && optionBalanceItemCls('hover'),
          disabled && optionBalanceItemCls('disabled'),
          reserveIconSpace && optionBalanceItemCls('has-icon'),
          className,
        )}
        ref={ref}
        left={
          <G horizontal='auto 1fr' center gap={2}>
            {reserveIconSpace ? (
              <G className={optionBalanceItemCls('icon')}>{icon}</G>
            ) : (
              icon
            )}
            <Text>{label}</Text>
          </G>
        }
        right={children}
        onClick={handleClick}
      />
    )
  },
)

const balanceItemCls = classes(css`
  width: 100%;
  height: 32px;
  justify-content: space-between;
`)

const commonBalanceItemCls = classes(css`
  &-label-header {
    ${styles.textHead}
  }
`)

const optionBalanceItemCls = classes(css`
  padding-inline: 8px 20px;
  cursor: pointer;
  ${styles.borderRadiusSM}
  &-has-icon {
    padding-inline-start: 4px;
  }
  &-disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  &-hover:hover:not(&-disabled) {
    color: white;
    background-color: var(--color);
  }
  &-hover:hover:not(&-disabled) &-icon-checked {
    color: white;
  }
  &-icon {
    min-width: 16px;
    &-checked {
      color: var(--color);
      translate: 0 1px;
    }
  }
`)
