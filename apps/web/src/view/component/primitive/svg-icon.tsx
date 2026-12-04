import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithRef } from 'react'
import { classes } from 'src/view/styles/classes'

const svgSources = import.meta.glob<string>('../../assets/**/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const svgUrls = import.meta.glob<string>('../../assets/**/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
})
const sourcesByUrl = new Map(
  Object.entries(svgSources).map(([path, source]) => [svgUrls[path], source]),
)
const svgCache = new Map<string, { original: string; monochrome: string }>()

const getSvg = (src: string) => {
  const cached = svgCache.get(src)
  if (cached) return cached

  const source = sourcesByUrl.get(src)
  if (!source) return undefined

  const svg = new DOMParser().parseFromString(
    source,
    'image/svg+xml',
  ).documentElement
  svg.removeAttribute('width')
  svg.removeAttribute('height')
  const original = svg.outerHTML
  if (!svg.hasAttribute('fill')) svg.setAttribute('fill', 'currentColor')
  for (const element of [svg, ...svg.querySelectorAll('[stroke], [fill]')]) {
    for (const attribute of ['stroke', 'fill']) {
      const value = element.getAttribute(attribute)
      if (value && value.toLowerCase() !== 'none') {
        element.setAttribute(attribute, 'currentColor')
      }
    }
  }
  const result = { original, monochrome: svg.outerHTML }
  svgCache.set(src, result)
  return result
}

export interface SvgIconProps extends ComponentPropsWithRef<'span'> {
  src: string
  strokeWidth?: number
  preserveColor?: boolean
}

export const Icon = forwardRef<HTMLSpanElement, SvgIconProps>(
  ({ src, strokeWidth = 1.5, preserveColor = false, className, ...rest }, ref) => {
    const svg = getSvg(src)
    const __html = (svg?.[preserveColor ? 'original' : 'monochrome'] ?? '').replace(
      /stroke-width="[^"]*"/g,
      `stroke-width="${strokeWidth}"`,
    )
    return (
      <span
        {...rest}
        ref={ref}
        className={cx(cls(), className, 'svg-icon')}
        dangerouslySetInnerHTML={{ __html }}
      />
    )
  },
)

const cls = classes(css`
  @layer local-components {
    display: inline-flex;
    width: var(--icon-size-sm);
    height: var(--icon-size-sm);
    svg {
      width: 100%;
      height: 100%;
      display: block;
    }
  }
`)
