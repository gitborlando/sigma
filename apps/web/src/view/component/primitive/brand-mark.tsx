import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { classes } from 'src/view/styles/classes'

type BrandMarkProps = ComponentPropsWithoutRef<'svg'> & { size?: number | string }

export const BrandMark = forwardRef<SVGSVGElement, BrandMarkProps>(
  ({ size = 'var(--size-xs)', className, children, ...rest }, ref) => (
    <svg
      viewBox='0 0 96 96'
      fill='currentColor'
      width={size}
      height={size}
      {...rest}
      ref={ref}
      className={cx(cls(), className)}>
      {children}
      <path d='M10 8H82L83 34H79C75 19 68 13 52 13H35L63 46L25 75H55C72 75 79 70 85 54H89L83 88H6V84L44 53L10 12Z' />
    </svg>
  ),
)

const cls = classes(css`
  @layer local-components {
    display: block;
    flex: none;
  }
`)
