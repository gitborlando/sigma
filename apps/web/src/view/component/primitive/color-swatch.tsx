import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { square, type SquareSize } from 'src/view/component/utils/square'
import { mergeRefs } from 'src/view/component/utils/merge-refs'
import { classes } from 'src/view/styles/classes'

export type ColorSwatchProps = ComponentPropsWithoutRef<'button'> & {
  gradient?: string
  imageSrc?: string
  size?: SquareSize | 'swatch'
  active?: boolean
  interactive?: boolean
}

export const ColorSwatch = forwardRef<
  HTMLButtonElement | HTMLSpanElement,
  ColorSwatchProps
>(
  (
    {
      color,
      gradient,
      imageSrc,
      size = 'xs',
      active,
      disabled,
      interactive,
      className,
      type = 'button',
      children,
      ...rest
    },
    ref,
  ) => {
    const clickable = interactive ?? !!rest.onClick
    const Root = clickable ? 'button' : 'span'
    return (
      <Root
        aria-label={color ?? gradient}
        {...rest}
        ref={mergeRefs(ref)}
        onClick={clickable ? rest.onClick : undefined}
        {...(clickable
          ? { type, disabled, 'aria-pressed': active }
          : { role: 'img' })}
        data-size={size}
        data-active={active}
        data-interactive={clickable}
        aria-disabled={disabled}
        className={cx(square(), cls(), className)}>
        <span
          className={cls('paint')}
          style={{ backgroundColor: color, backgroundImage: gradient }}>
          {imageSrc && <img src={imageSrc} alt='' />}
        </span>
        {children}
      </Root>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    & {
      border-radius: var(--radius-sm);
      background: repeating-conic-gradient(
          var(--border-strong) 0 25%,
          var(--bg-surface) 0 50%
        )
        0 0 / var(--space-md) var(--space-md);
      box-shadow: var(--shadow-sm);
    }
    &[data-size='swatch'] {
      --edge: var(--size-swatch);
      border-radius: var(--radius-swatch);
    }
    &-paint,
    & img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border-radius: inherit;
      object-fit: cover;
      pointer-events: none;
    }
  }
`)
