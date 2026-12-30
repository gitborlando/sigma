import { SvgPathParser } from 'src/editor/io/svg/svg-path-parser'
import type { SvgBox } from 'src/editor/io/types'
import { Matrix } from 'src/editor/geometry'

export class SvgDocument {
  static readonly namespace = 'http://www.w3.org/2000/svg'
  static readonly localPaintPattern = /^url\(\s*['"]?#([^\s'"()]+)['"]?\s*\)$/i
  private static readonly ignored = new Set([
    'defs',
    'title',
    'desc',
    'metadata',
    'script',
  ])
  private static readonly shapes = new Set([
    'path',
    'rect',
    'circle',
    'ellipse',
    'line',
    'polyline',
    'polygon',
    'text',
  ])
  private static readonly advanced =
    'filter, mask, clipPath, pattern, use, image, radialGradient, foreignObject, style, marker, switch'

  static parse(markup: string) {
    const document = new DOMParser().parseFromString(markup, 'image/svg+xml')
    const root = document.documentElement
    if (
      root.localName === 'svg' &&
      (!root.namespaceURI || root.namespaceURI === this.namespace) &&
      !document.querySelector('parsererror')
    )
      return root
  }

  static extractMarkup(text: string) {
    if (!/<svg(?:\s|\/?>)/.test(text)) return
    const markup = text.trim()
    if (this.parse(markup)) return markup
    const fragment = /<svg(?:\s|>)[\s\S]*<\/svg\s*>|<svg(?:\s[^<>]*?)?\/>/.exec(
      markup,
    )?.[0]
    if (fragment && this.parse(fragment)) return fragment
  }

  static parseLength(source: string | null | undefined, fallback = 0) {
    if (source == null || source === '') return fallback
    const match =
      /^([+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?)(px|in|cm|mm|pt|pc|q)?$/i.exec(
        source.trim(),
      )
    if (!match) throw new Error('Unsupported SVG length')
    const units: Record<string, number> = {
      px: 1,
      in: 96,
      cm: 96 / 2.54,
      mm: 96 / 25.4,
      pt: 4 / 3,
      pc: 16,
      q: 96 / 101.6,
    }
    const length = Number(match[1]) * (units[match[2]?.toLowerCase()] ?? 1)
    if (!Number.isFinite(length)) throw new Error('Invalid SVG length')
    return length
  }

  private static transformStep(
    name: string,
    [first, second, third, fourth, fifth, sixth]: number[],
    size: number,
  ) {
    const matrix = Matrix.identity()
    switch (name) {
      case 'matrix':
        if (size === 6) return new Matrix(first, second, third, fourth, fifth, sixth)
        break
      case 'translate':
        if (size === 1 || size === 2) return matrix.translate(first, second ?? 0)
        break
      case 'scale':
        if (size === 1 || size === 2) return matrix.scale(first, second ?? first)
        break
      case 'rotate':
        if (size === 1 || size === 3)
          return matrix.rotate(first, { x: second ?? 0, y: third ?? 0 })
        break
      case 'skewX':
        if (size === 1) return matrix.set({ c: Math.tan((first * Math.PI) / 180) })
        break
      case 'skewY':
        if (size === 1) return matrix.set({ b: Math.tan((first * Math.PI) / 180) })
        break
    }
    throw new Error('Invalid SVG transform')
  }

  static parseTransform(source: string | null) {
    const matrix = Matrix.identity()
    let tail = source?.trim() ?? ''
    while (tail) {
      const step = /^(\w+)\(\s*([^()]*)\)\s*,?\s*/.exec(tail)
      if (!step) throw new Error('Unsupported SVG transform')

      const numbers = SvgPathParser.parseNumbers(step[2])
      matrix.append(this.transformStep(step[1], numbers, numbers.length))
      tail = tail.slice(step[0].length)
    }
    if (!matrix.tuple().every(Number.isFinite)) throw new Error('Invalid SVG matrix')
    return matrix
  }

  static readViewport(element: Element) {
    const source = element.getAttribute('viewBox')
    const [x, y, boxWidth, boxHeight] = source
      ? SvgPathParser.parseNumbers(source)
      : []
    const box =
      boxWidth > 0 && boxHeight > 0
        ? { x, y, width: boxWidth, height: boxHeight }
        : undefined
    const intrinsic = (name: 'width' | 'height') => {
      const length = element.getAttribute(name)
      return length?.endsWith('%') ? 0 : this.parseLength(length)
    }
    const width = intrinsic('width')
    const height = intrinsic('height')
    const ratio = box ? box.width / box.height : 1
    return {
      box,
      width: width || height * ratio || box?.width || 0,
      height: height || width / ratio || box?.height || 0,
    }
  }

  static viewMatrix(
    element: Element,
    box: SvgBox | undefined,
    width: number,
    height: number,
  ) {
    const matrix = Matrix.identity()
    if (!box) return matrix

    const [align = 'xMidYMid', fit = 'meet'] = (
      element.getAttribute('preserveAspectRatio') ?? ''
    )
      .trim()
      .split(/\s+/)
      .filter(Boolean)
    const sx = width / box.width,
      sy = height / box.height
    if (align === 'none') return matrix.translate(-box.x, -box.y).scale(sx, sy)

    const scale = fit === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy)
    const alignFactor = (axis: string) => ({ Min: 0, Mid: 0.5, Max: 1 })[axis] ?? 0.5
    const dx = (width - box.width * scale) * alignFactor(align.slice(1, 4))
    const dy = (height - box.height * scale) * alignFactor(align.slice(5, 8))
    return matrix.translate(-box.x, -box.y).scale(scale, scale).translate(dx, dy)
  }

  static isShape(element: Element) {
    return this.shapes.has(element.localName)
  }

  static isIgnored(element: Element) {
    return this.ignored.has(element.localName)
  }

  static needsFallback(root: Element) {
    return !!root.querySelector(this.advanced)
  }

  private static isSafeAttribute(element: Element, attribute: Attr) {
    const { localName, value } = attribute
    const compact = value.replace(/[\u0000-\u0020\u007f]/g, '')
    if (localName.toLowerCase().startsWith('on') || /javascript:/i.test(compact))
      return false
    if (localName !== 'href' && localName !== 'src') return true
    return (
      compact.startsWith('#') ||
      (['image', 'feImage'].includes(element.localName) &&
        /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(
          compact,
        ))
    )
  }

  static sanitize(root: Element) {
    for (const element of [root, ...root.querySelectorAll('*')]) {
      if (
        /^(script|foreignObject|animate|animateMotion|animateTransform|set|discard|a)$/i.test(
          element.localName,
        )
      ) {
        if (element.localName === 'a') element.replaceWith(...element.childNodes)
        else element.remove()
        continue
      }
      for (const attribute of Array.from(element.attributes)) {
        if (!this.isSafeAttribute(element, attribute))
          element.removeAttributeNode(attribute)
      }
    }
    if (!root.namespaceURI) root.setAttribute('xmlns', this.namespace)
    return root
  }
}
