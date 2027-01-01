import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { classes } from 'src/view/styles/classes'

// A sibling of the positioner: Ark still handles outside presses in capture phase.
export const DropdownShield = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<'div'>
>(({ className, ...rest }, ref) => (
  <div
    aria-hidden='true'
    {...rest}
    ref={ref}
    className={cx(cls(), className)}
    onPointerDown={(event) => {
      event.preventDefault()
      event.stopPropagation()
    }}
    onMouseDown={(event) => {
      event.preventDefault()
      event.stopPropagation()
    }}
    onContextMenu={(event) => event.preventDefault()}
  />
))

const cls = classes(css`
  @layer local-components {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-dropdown) - 1);
    pointer-events: auto;
  }
`)
