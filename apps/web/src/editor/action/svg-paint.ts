import Color from 'color'
import { localPaint, svgLength, type SvgBox } from 'src/editor/action/svg-document'
import { svgNumbers } from 'src/editor/action/svg-path-parser'
import type { DocCreator } from 'src/editor/doc/creator'

const defaults = {
  fill: 'black',
  'fill-opacity': '1',
  'fill-rule': 'nonzero',
  stroke: 'none',
  'stroke-width': '1',
  'stroke-opacity': '1',
  'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter',
  'stroke-dasharray': 'none',
  color: 'black',
  visibility: 'visible',
  'font-size': '16',
  'font-weight': '400',
  'font-family': 'Arial',
  'text-anchor': 'start',
}
export type SvgStyle = { [Key in keyof typeof defaults]: string } & {
  opacity: number
}
export const svgDefaultStyle: SvgStyle = { ...defaults, opacity: 1 }

export function svgProperties(element: Element) {
  const declarations = document.createElement('span').style
  declarations.cssText = element.getAttribute('style') ?? ''
  return (name: string) =>
    declarations.getPropertyValue(name).trim() ||
    element.getAttribute(name)?.trim() ||
    ''
}

function fraction(source: string) {
  const value = source.endsWith('%')
    ? Number(source.slice(0, -1)) / 100
    : Number(source)
  if (!Number.isFinite(value)) throw new Error('Invalid SVG fraction')
  return Math.min(1, Math.max(0, value))
}

export function inheritSvgStyle(
  parent: SvgStyle,
  property: ReturnType<typeof svgProperties>,
) {
  const style = { ...parent }
  for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
    const override = property(key)
    if (override === 'initial') style[key] = defaults[key]
    else if (override && override !== 'inherit' && override !== 'unset')
      style[key] = override
  }
  const opacity = property('opacity')
  if (opacity && !['inherit', 'initial', 'unset'].includes(opacity))
    style.opacity *= fraction(opacity)
  return style
}

function paintColor(source: string, current: string) {
  return Color(source.toLowerCase() === 'currentcolor' ? current : source).rgb()
}

function gradientStops(gradient: Element, currentColor: string) {
  let previous = 0
  return Array.from(gradient.children)
    .filter((child) => child.localName === 'stop')
    .map((stop) => {
      const property = svgProperties(stop)
      const offset = Math.max(previous, fraction(property('offset') || '0'))
      previous = offset
      const color = paintColor(
        property('stop-color') || 'black',
        property('color') || currentColor,
      )
      return {
        offset,
        color: color
          .alpha(color.alpha() * fraction(property('stop-opacity') || '1'))
          .string(),
      }
    })
}

function linearPaint(
  gradient: Element,
  box: SvgBox,
  alpha: number,
  color: string,
  creator: DocCreator,
) {
  const units = gradient.getAttribute('gradientUnits')
  if (
    gradient.hasAttribute('gradientTransform') ||
    gradient.hasAttribute('href') ||
    gradient.hasAttribute('xlink:href') ||
    /reflect|repeat/.test(gradient.getAttribute('spreadMethod') ?? '')
  )
    throw new Error('Unsupported SVG gradient')

  const coordinate = (
    name: string,
    fallback: string,
    origin: number,
    size: number,
  ) => {
    const source = gradient.getAttribute(name) ?? fallback
    if (units !== 'userSpaceOnUse')
      return source.endsWith('%')
        ? Number(source.slice(0, -1)) / 100
        : svgLength(source)
    if (source.endsWith('%'))
      throw new Error('Unsupported user-space gradient percentage')
    return (svgLength(source) - origin) / size
  }
  const start = {
    x: coordinate('x1', '0%', box.x, box.width),
    y: coordinate('y1', '0%', box.y, box.height),
  }
  const end = {
    x: coordinate('x2', '100%', box.x, box.width),
    y: coordinate('y2', '0%', box.y, box.height),
  }
  const stops = gradientStops(gradient, color)
  return { ...creator.fillLinear(start, end), stops, alpha }
}

export function svgPaints(
  style: SvgStyle,
  box: SvgBox,
  gradients: Map<string, Element>,
  creator: DocCreator,
) {
  const paint = (source: string, opacity: string): S.Fill[] => {
    if (/^(none|transparent)$/i.test(source)) return []
    const alpha = fraction(opacity)
    const reference = localPaint.exec(source)
    const gradient = reference && gradients.get(reference[1])
    if (gradient) return [linearPaint(gradient, box, alpha, style.color, creator)]

    const color = paintColor(source, style.color)
    return color.alpha() ? [creator.fillColor(color.string(), alpha)] : []
  }
  return {
    fills: paint(style.fill, style['fill-opacity']),
    stroke: svgStroke(style, paint, creator),
  }
}

function svgStroke(
  style: SvgStyle,
  paint: (source: string, opacity: string) => S.Fill[],
  creator: DocCreator,
) {
  const fills = paint(style.stroke, style['stroke-opacity'])
  if (!fills.length) return creator.stroke()
  const width = svgLength(style['stroke-width'])
  if (width <= 0) return creator.stroke()

  const cap = style['stroke-linecap']
  const join = style['stroke-linejoin']
  if (
    !['butt', 'round', 'square'].includes(cap) ||
    !['miter', 'round', 'bevel'].includes(join)
  )
    throw new Error('Unsupported SVG stroke')
  const dashArray =
    style['stroke-dasharray'] === 'none' ? [] : svgNumbers(style['stroke-dasharray'])
  if (dashArray.length > 2 || dashArray.some((length) => length < 0))
    throw new Error('Unsupported SVG dash array')
  const [dash = 0, gap = dash] = dashArray
  return creator.stroke({
    fills,
    width,
    cap: cap as CanvasLineCap,
    join: join as CanvasLineJoin,
    style: dash || gap ? 'dashed' : 'solid',
    dash,
    gap,
  })
}
