import { css, cx } from '@emotion/css'
import type { LucideIcon, LucideProps } from 'lucide-react'
import { forwardRef } from 'react'
import { classes } from 'src/view/styles/classes'

export const Lucide = forwardRef<
  SVGSVGElement,
  LucideProps & { icon: LucideIcon; active?: boolean }
>(
  (
    {
      icon: Icon,
      className,
      size = 'var(--icon-size-sm)',
      strokeWidth = 1.75,
      active,
      ...rest
    },
    ref,
  ) => (
    <Icon
      {...rest}
      ref={ref}
      className={cx(cls(), className)}
      size={size}
      strokeWidth={strokeWidth}
      data-active={active || undefined}
    />
  ),
)

const cls = classes(css`
  @layer local-components {
    &[data-active='true'] {
      color: var(--accent-strong);
    }
  }
`)
