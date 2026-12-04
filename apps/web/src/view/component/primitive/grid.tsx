import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithRef, type CSSProperties } from 'react'
import { classes } from 'src/view/styles/classes'

export type GridProps = {
  horizontal?: string | true
  vertical?: string | true
  center?: boolean
  fit?: boolean
  gap?: CSSProperties['gap']
  jc?: CSSProperties['justifyContent']
  ji?: CSSProperties['justifyItems']
  ac?: CSSProperties['alignContent']
  ai?: CSSProperties['alignItems']
} & ComponentPropsWithRef<'div'>

export const Grid = forwardRef<HTMLDivElement, GridProps>(
  (
    {
      style,
      className,
      horizontal,
      vertical,
      gap,
      center,
      fit,
      jc,
      ji,
      ac,
      ai,
      ...rest
    },
    ref,
  ) => {
    const layout: CSSProperties = {}
    if (gap !== undefined) layout.gap = gap
    if (jc !== undefined) layout.justifyContent = jc
    if (ji !== undefined) layout.justifyItems = ji
    if (ac !== undefined) layout.alignContent = ac
    if (ai !== undefined) layout.alignItems = ai
    if (horizontal === true) layout.gridAutoFlow = 'column'
    else if (horizontal !== undefined) layout.gridTemplateColumns = horizontal
    if (vertical === true) layout.gridAutoFlow = 'row'
    else if (vertical !== undefined) layout.gridTemplateRows = vertical

    return (
      <div
        {...rest}
        ref={ref}
        className={cx(cls(), className)}
        data-fit={fit || undefined}
        data-center={center || undefined}
        data-horizontal={!!horizontal || undefined}
        data-vertical={!!vertical || undefined}
        style={{ ...layout, ...style }}
      />
    )
  },
)

export const G = Grid

const cls = classes(css`
  @layer local-components {
    width: 100%;
    height: 100%;
    position: relative;
    display: grid;
    &[data-fit] {
      width: fit-content;
      height: fit-content;
    }
    &[data-center] {
      place-content: center;
      place-items: center;
    }
    &[data-center][data-horizontal]:not([data-vertical]) {
      justify-content: normal;
      justify-items: normal;
    }
    &[data-center][data-vertical]:not([data-horizontal]) {
      align-content: normal;
      align-items: normal;
    }
  }
`)
