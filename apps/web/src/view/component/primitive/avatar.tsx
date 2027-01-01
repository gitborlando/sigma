import { css, cx } from '@emotion/css'
import { Children, forwardRef, useState, type ComponentPropsWithoutRef } from 'react'
import { square, type SquareSize } from 'src/view/component/utils/square'
import { mergeRefs } from 'src/view/component/utils/merge-refs'
import { classes, withCssVars } from 'src/view/styles/classes'

export type AvatarProps = ComponentPropsWithoutRef<'button'> & {
  name: string
  src?: string
  size?: SquareSize
  ringColor?: string
  online?: boolean
  active?: boolean
  interactive?: boolean
}

const initials = (name: string) => {
  const words = name.match(/\S+/gu)
  if (!words) return ''
  const first = Array.from(words[0])
  if (words.length === 1) return first.slice(0, 2).join('').toUpperCase()
  return [first[0], Array.from(words[words.length - 1])[0]].join('').toUpperCase()
}

export const Avatar = forwardRef<HTMLButtonElement | HTMLSpanElement, AvatarProps>(
  (
    {
      name,
      src,
      size = 'sm',
      ringColor,
      online,
      active,
      interactive,
      disabled,
      className,
      style,
      children,
      type = 'button',
      ...rest
    },
    ref,
  ) => {
    const [failedSrc, setFailedSrc] = useState<string>()
    const clickable = interactive ?? !!rest.onClick
    const Root = clickable ? 'button' : 'span'
    return (
      <Root
        aria-label={name}
        {...rest}
        ref={mergeRefs(ref)}
        onClick={clickable ? rest.onClick : undefined}
        {...(clickable ? { type, disabled } : { role: 'img' })}
        className={cx(square(), cls(), className)}
        data-size={size}
        data-online={online}
        data-active={active}
        data-interactive={clickable}
        aria-disabled={disabled}
        style={withCssVars(style, { '--avatar-ring': ringColor })}>
        {src && failedSrc !== src ? (
          <img src={src} alt='' onError={() => setFailedSrc(src)} />
        ) : (
          (children ?? initials(name))
        )}
      </Root>
    )
  },
)

type AvatarStackProps = ComponentPropsWithoutRef<'span'> & {
  max?: number
  size?: SquareSize
}

export const AvatarStack = forwardRef<HTMLSpanElement, AvatarStackProps>(
  ({ children, max, size, className, ...rest }, ref) => {
    const avatars = Children.toArray(children)
    const visible = avatars.slice(
      0,
      max === undefined ? undefined : Math.max(0, max),
    )
    const overflow = avatars.length - visible.length
    return (
      <span {...rest} className={cx(cls('stack'), className)} ref={ref}>
        {visible}
        {overflow > 0 && (
          <Avatar name={`+${overflow}`} size={size}>
            +{overflow}
          </Avatar>
        )}
      </span>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    & {
      border-radius: 50%;
      background: var(--accent-soft);
      color: var(--accent-strong);
      font-size: var(--font-size-xs);
      font-weight: var(--font-weight-heading);
      box-shadow: 0 0 0 calc(2 * var(--border-width))
        var(--avatar-ring, var(--bg-surface));
    }
    & img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: inherit;
    }
    &[data-online='true']::after {
      content: '';
      position: absolute;
      bottom: 0;
      right: 0;
      width: var(--space-md);
      aspect-ratio: 1;
      border-radius: 50%;
      background: var(--positive);
      border: var(--border-width) solid var(--bg-surface);
    }
    &-stack {
      display: inline-flex;
      align-items: center;
    }
    &-stack > * + * {
      margin-inline-start: calc(-1 * var(--space-sm));
    }
    &-stack > :focus-visible {
      z-index: 1;
    }
  }
`)
