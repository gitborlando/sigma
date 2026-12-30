import Color from 'color'
import { SvgDocument } from 'src/editor/io/svg/svg-document'
import type { SvgBox } from 'src/editor/io/types'
import { SvgPathParser } from 'src/editor/io/svg/svg-path-parser'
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
export class SvgPaint {
  static readonly defaultStyle: SvgStyle = { ...defaults, opacity: 1 }

  static readProperties(element: Element) {
    const declarations = document.createElement('span').style
    declarations.cssText = element.getAttribute('style') ?? ''
    return (name: string) =>
      declarations.getPropertyValue(name).trim() ||
      element.getAttribute(name)?.trim() ||
      ''
  }

  private static parseFraction(source: string) {
    const value = source.endsWith('%')
      ? Number(source.slice(0, -1)) / 100
      : Number(source)
    if (!Number.isFinite(value)) throw new Error('Invalid SVG fraction')
    return Math.min(1, Math.max(0, value))
  }

  static inheritStyle(
    parent: SvgStyle,
    property: ReturnType<typeof SvgPaint.readProperties>,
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
      style.opacity *= this.parseFraction(opacity)
    return style
  }

  private static parseColor(source: string, current: string) {
    return Color(source.toLowerCase() === 'currentcolor' ? current : source).rgb()
  }

  private static parseGradientStops(gradient: Element, currentColor: string) {
    let previous = 0
    return Array.from(gradient.children)
      .filter((child) => child.localName === 'stop')
      .map((stop) => {
        const property = this.readProperties(stop)
        const offset = Math.max(
          previous,
          this.parseFraction(property('offset') || '0'),
        )
        previous = offset
        const color = this.parseColor(
          property('stop-color') || 'black',
          property('color') || currentColor,
        )
        return {
          offset,
          color: color
            .alpha(
              color.alpha() * this.parseFraction(property('stop-opacity') || '1'),
            )
            .string(),
        }
      })
  }

  private static parseLinearGradient(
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
          : SvgDocument.parseLength(source)
      if (source.endsWith('%'))
        throw new Error('Unsupported user-space gradient percentage')
      return (SvgDocument.parseLength(source) - origin) / size
    }
    const start = {
      x: coordinate('x1', '0%', box.x, box.width),
      y: coordinate('y1', '0%', box.y, box.height),
    }
    const end = {
      x: coordinate('x2', '100%', box.x, box.width),
      y: coordinate('y2', '0%', box.y, box.height),
    }
    const stops = this.parseGradientStops(gradient, color)
    return { ...creator.fillLinear(start, end), stops, alpha }
  }

  static parsePaints(
    style: SvgStyle,
    box: SvgBox,
    gradients: Map<string, Element>,
    creator: DocCreator,
  ) {
    const paint = (source: string, opacity: string): S.Fill[] => {
      if (/^(none|transparent)$/i.test(source)) return []
      const alpha = this.parseFraction(opacity)
      const reference = SvgDocument.localPaintPattern.exec(source)
      const gradient = reference && gradients.get(reference[1])
      if (gradient)
        return [this.parseLinearGradient(gradient, box, alpha, style.color, creator)]

      const color = this.parseColor(source, style.color)
      return color.alpha() ? [creator.fillColor(color.string(), alpha)] : []
    }
    return {
      fills: paint(style.fill, style['fill-opacity']),
      stroke: this.parseStroke(style, paint, creator),
    }
  }

  private static parseStroke(
    style: SvgStyle,
    paint: (source: string, opacity: string) => S.Fill[],
    creator: DocCreator,
  ) {
    const fills = paint(style.stroke, style['stroke-opacity'])
    if (!fills.length) return creator.stroke()
    const width = SvgDocument.parseLength(style['stroke-width'])
    if (width <= 0) return creator.stroke()

    const cap = style['stroke-linecap']
    const join = style['stroke-linejoin']
    if (
      !['butt', 'round', 'square'].includes(cap) ||
      !['miter', 'round', 'bevel'].includes(join)
    )
      throw new Error('Unsupported SVG stroke')
    const dashArray =
      style['stroke-dasharray'] === 'none'
        ? []
        : SvgPathParser.parseNumbers(style['stroke-dasharray'])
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
}
