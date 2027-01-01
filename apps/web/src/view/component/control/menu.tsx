import { Menu as ArkMenu, Portal, type MenuRootProps } from '@ark-ui/react'
import { css, cx } from '@emotion/css'
import { Check, ChevronRight } from 'lucide-react'
import {
  Fragment,
  forwardRef,
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'
import { formatShortcut } from 'src/shared/shortcut'
import { Kbd } from 'src/view/component/primitive/kbd'
import { DropdownShield } from 'src/view/component/utils/dropdown-shield'
import { mergeRefs } from 'src/view/component/utils/merge-refs'
import { classes } from 'src/view/styles/classes'

export { ArkMenu as MenuPrimitives }

export type MenuItem = (
  | { callback: (context: any) => any; shortcut?: string }
  | { checked: boolean; onChecked: (checked: boolean) => void }
  | { render: (item: MenuItem) => ReactNode }
) & {
  name: string
  icon?: ReactNode
  danger?: boolean
  when?: () => boolean
  children?: MenuItem[][]
}

export interface MenuProps extends Omit<MenuRootProps, 'children'> {
  children?: ReactNode
  context?: unknown
  menus: MenuItem[][]
  triggerType?: 'click' | 'context' | 'hover'
  triggerProps?: ComponentPropsWithoutRef<typeof ArkMenu.Trigger>
  className?: string
}

export const Menu = forwardRef<HTMLElement, MenuProps>(
  (
    {
      children,
      menus,
      context,
      triggerType = 'click',
      triggerProps,
      className,
      ...rest
    },
    ref,
  ) => {
    const closeTimer = useRef<ReturnType<typeof setTimeout>>()
    useEffect(() => () => clearTimeout(closeTimer.current), [])

    return (
      <ArkMenu.Root {...rest}>
        <ArkMenu.Context>
          {(menu) => {
            const enter = () => {
              clearTimeout(closeTimer.current)
              menu.setOpen(true)
            }
            const leave = () => {
              clearTimeout(closeTimer.current)
              closeTimer.current = setTimeout(() => menu.setOpen(false), 150)
            }
            const hoverProps =
              triggerType === 'hover'
                ? { onPointerEnter: enter, onPointerLeave: leave }
                : {}

            return (
              <>
                {children != null &&
                  (triggerType === 'context' ? (
                    <ArkMenu.ContextTrigger
                      {...triggerProps}
                      ref={mergeRefs(ref)}
                      asChild>
                      {children}
                    </ArkMenu.ContextTrigger>
                  ) : (
                    <ArkMenu.Trigger
                      {...triggerProps}
                      {...hoverProps}
                      ref={mergeRefs(ref)}
                      asChild>
                      {children}
                    </ArkMenu.Trigger>
                  ))}
                {!!menus.length && (
                  <MenuContent
                    shield={triggerType !== 'hover' && menu.open}
                    context={context}
                    className={className}
                    menus={menus}
                    {...hoverProps}
                  />
                )}
              </>
            )
          }}
        </ArkMenu.Context>
      </ArkMenu.Root>
    )
  },
)

type MenuContentProps = ComponentPropsWithoutRef<typeof ArkMenu.Content> & {
  shield?: boolean
  menus: MenuItem[][]
  context?: unknown
}

const MenuContent = ({
  menus,
  context,
  className,
  shield,
  ...rest
}: MenuContentProps) => (
  <Portal>
    {shield && <DropdownShield />}
    <ArkMenu.Positioner className={cls('positioner')}>
      <ArkMenu.Content {...rest} className={cx(cls(), 'menu-content', className)}>
        {menus.map((group, groupIndex) => (
          <Fragment key={groupIndex}>
            {group.map((item) => {
              const disabled = item.when ? !item.when() : false
              const label = (
                <span className={cls('label')}>
                  {item.icon && (
                    <span className={cls('indicator-slot')}>{item.icon}</span>
                  )}
                  <span className={cls('text')}>{item.name}</span>
                </span>
              )
              if (item.children?.length && disabled)
                return (
                  <ArkMenu.Item
                    key={item.name}
                    value={item.name}
                    disabled
                    data-danger={item.danger}
                    className={cls('item')}>
                    {label}
                    <ChevronRight className={cls('icon')} />
                  </ArkMenu.Item>
                )
              if (item.children?.length)
                return (
                  <ArkMenu.Root
                    key={item.name}
                    positioning={{ placement: 'right-start', gutter: 4 }}>
                    <ArkMenu.TriggerItem
                      className={cls('item')}
                      data-danger={item.danger}>
                      {label}
                      <ChevronRight className={cls('icon')} />
                    </ArkMenu.TriggerItem>
                    <MenuContent context={context} menus={item.children} {...rest} />
                  </ArkMenu.Root>
                )
              if ('render' in item)
                return (
                  <div
                    key={item.name}
                    data-danger={item.danger}
                    data-disabled={disabled || undefined}>
                    {item.icon}
                    {item.render(item)}
                  </div>
                )
              if ('checked' in item)
                return (
                  <ArkMenu.CheckboxItem
                    key={item.name}
                    value={item.name}
                    disabled={disabled}
                    checked={item.checked}
                    data-danger={item.danger}
                    onCheckedChange={(checked) => item.onChecked(checked === true)}
                    className={cls('item')}>
                    <span className={cls('label')}>
                      <span className={cls('indicator-slot')}>
                        <ArkMenu.ItemIndicator>
                          <Check className={cls('icon')} />
                        </ArkMenu.ItemIndicator>
                      </span>
                      {label}
                    </span>
                  </ArkMenu.CheckboxItem>
                )
              return (
                <ArkMenu.Item
                  key={item.name}
                  value={item.name}
                  disabled={disabled}
                  onSelect={() => item.callback(context ?? {})}
                  data-danger={item.danger}
                  className={cls('item')}>
                  {label}
                  {item.shortcut && (
                    <Kbd className={cls('shortcut')}>
                      {formatShortcut(item.shortcut)}
                    </Kbd>
                  )}
                </ArkMenu.Item>
              )
            })}
            {groupIndex < menus.length - 1 && (
              <ArkMenu.Separator className={cls('separator')} />
            )}
          </Fragment>
        ))}
      </ArkMenu.Content>
    </ArkMenu.Positioner>
  </Portal>
)

const cls = classes(css`
  @layer local-components {
    & {
      min-width: var(--menu-width);
      width: max-content;
      max-width: var(--menu-max-width);
      padding: var(--space-sm);
      outline: none;
      background: var(--bg-surface);
      color: var(--text-primary);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-popup);
      max-height: var(--available-height);
      overflow-y: auto;
      overscroll-behavior: contain;
      z-index: var(--z-dropdown);
    }
    &-positioner {
      z-index: var(--z-dropdown);
    }
    &-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-md);
      min-height: var(--row-height);
      padding-inline: var(--space-sm) var(--space-md);
      border-radius: var(--radius-sm);
      font-size: var(--font-size-sm);
      outline: none;
      cursor: pointer;
      &[data-highlighted] {
        color: var(--accent-strong);
        background: var(--accent-soft);
      }
      &[data-disabled] {
        opacity: 0.4;
        cursor: not-allowed;
      }
    }
    & > [data-danger='true'] {
      color: var(--danger);
    }
    &-label {
      display: inline-flex;
      align-items: center;
      gap: var(--space-xs);
      min-width: 0;
      line-height: 1.4;
    }
    &-text,
    &-item > span:not(&-label) {
      line-height: 1.4;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    &-indicator-slot {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--icon-size-sm);
      height: var(--icon-size-sm);
      flex-shrink: 0;
      & > [data-part='item-indicator'] {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        &[hidden] {
          display: none;
        }
      }
    }
    &-icon {
      width: var(--icon-size-sm);
      height: var(--icon-size-sm);
    }
    &-shortcut {
      color: var(--text-muted);
    }
    &-item[data-highlighted] &-shortcut {
      color: inherit;
    }
    &-separator {
      border: none;
      border-top: var(--border-width) solid var(--border-subtle);
      margin-block: var(--space-xs);
    }
  }
`)
