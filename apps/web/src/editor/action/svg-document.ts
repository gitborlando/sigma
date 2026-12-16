import { svgNumbers } from 'src/editor/action/svg-path-parser'
import { Matrix } from 'src/editor/geometry'

export const svgNamespace = 'http://www.w3.org/2000/svg'
export const localPaint = /^url\(\s*['"]?#([^\s'"()]+)['"]?\s*\)$/i
const ignored = new Set(['defs', 'title', 'desc', 'metadata', 'script'])
const shapes = new Set([
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
])
const advanced =
  'filter, mask, clipPath, pattern, use, image, radialGradient, foreignObject, style, marker, switch'

export function parseSvgDocument(markup: string) {
  const document = new DOMParser().parseFromString(markup, 'image/svg+xml')
  const root = document.documentElement
  if (
    root.localName === 'svg' &&
    (!root.namespaceURI || root.namespaceURI === svgNamespace) &&
    !document.querySelector('parsererror')
  )
    return root
}

export function extractSvgMarkup(text: string) {
  if (!/<svg(?:\s|\/?>)/.test(text)) return
  const markup = text.trim()
  if (parseSvgDocument(markup)) return markup
  const fragment = /<svg(?:\s|>)[\s\S]*<\/svg\s*>|<svg(?:\s[^<>]*?)?\/>/.exec(
    markup,
  )?.[0]
  if (fragment && parseSvgDocument(fragment)) return fragment
}

export const svgLength = (source: string | null | undefined, fallback = 0) => {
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

function transformStep(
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

export function svgTransform(source: string | null) {
  const matrix = Matrix.identity()
  let tail = source?.trim() ?? ''
  while (tail) {
    const step = /^(\w+)\(\s*([^()]*)\)\s*,?\s*/.exec(tail)
    if (!step) throw new Error('Unsupported SVG transform')

    const numbers = svgNumbers(step[2])
    matrix.append(transformStep(step[1], numbers, numbers.length))
    tail = tail.slice(step[0].length)
  }
  if (!matrix.tuple().every(Number.isFinite)) throw new Error('Invalid SVG matrix')
  return matrix
}

export type SvgBox = { x: number; y: number; width: number; height: number }
export function svgViewport(element: Element) {
  const source = element.getAttribute('viewBox')
  const [x, y, boxWidth, boxHeight] = source ? svgNumbers(source) : []
  const box =
    boxWidth > 0 && boxHeight > 0
      ? { x, y, width: boxWidth, height: boxHeight }
      : undefined
  const intrinsic = (name: 'width' | 'height') => {
    const length = element.getAttribute(name)
    return length?.endsWith('%') ? 0 : svgLength(length)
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

export function svgViewMatrix(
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

export const svgImportScale = (width: number, height: number) => {
  const longest = Math.max(width, height)
  return longest > 640 ? 480 / longest : 1
}

export const isSvgShape = (element: Element) => shapes.has(element.localName)
export const ignoreSvgElement = (element: Element) => ignored.has(element.localName)
export const needsSvgFallback = (root: Element) => !!root.querySelector(advanced)

function safeSvgAttribute(element: Element, attribute: Attr) {
  const { localName, value } = attribute
  const compact = value.replace(/[\u0000-\u0020\u007f]/g, '')
  if (localName.toLowerCase().startsWith('on') || /javascript:/i.test(compact))
    return false
  if (localName !== 'href' && localName !== 'src') return true
  return (
    compact.startsWith('#') ||
    (['image', 'feImage'].includes(element.localName) &&
      /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(compact))
  )
}

export function sanitizeSvg(root: Element) {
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
      if (!safeSvgAttribute(element, attribute))
        element.removeAttributeNode(attribute)
    }
  }
  if (!root.namespaceURI) root.setAttribute('xmlns', svgNamespace)
  return root
}
