import { CSSProperties } from 'react'

export function classes(base: string) {
  return (sub?: string) => (sub ? `${base}-${sub}` : base)
}

export function withCssVars(
  style: CSSProperties | undefined,
  props: Record<string, any>,
) {
  return { ...style, ...props } as CSSProperties
}
