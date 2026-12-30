import { CSSProperties } from 'react'

export const classes = (base: string) => (sub?: string) =>
  sub ? `${base}-${sub}` : base

export const withCssVars = (
  style: CSSProperties | undefined,
  props: Record<string, any>,
) => ({ ...style, ...props }) as CSSProperties
