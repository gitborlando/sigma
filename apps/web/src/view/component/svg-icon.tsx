const svgSources = import.meta.glob<string>('../assets/**/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const svgUrls = import.meta.glob<string>('../assets/**/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
})
const svgByUrl = new Map(
  Object.entries(svgSources).map(([path, source]) => {
    const svg = new DOMParser().parseFromString(
      source,
      'image/svg+xml',
    ).documentElement
    svg.removeAttribute('width')
    svg.removeAttribute('height')
    for (const element of [svg, ...svg.querySelectorAll('[stroke], [fill]')]) {
      for (const attribute of ['stroke', 'fill']) {
        const value = element.getAttribute(attribute)
        if (value && value.toLowerCase() !== 'none') {
          element.setAttribute(attribute, 'currentColor')
        }
      }
    }
    return [svgUrls[path], svg.outerHTML]
  }),
)

export interface SvgIconProps extends ComponentPropsWithRef<'span'> {
  src: string
  strokeWidth?: number
}

export const Icon = forwardRef<HTMLSpanElement, SvgIconProps>(
  ({ src, strokeWidth = 1.5, className, ...rest }, ref) => {
    const __html = (svgByUrl.get(src) ?? '').replace(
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
    width: 16px;
    height: 16px;
    svg {
      width: 100%;
      height: 100%;
      display: block;
    }
  }
`)
