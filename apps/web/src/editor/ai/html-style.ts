import Color from 'color'
import type { AiFill, AiShadow, AiStroke, AiText } from 'src/editor/ai/schema'

const splitLayers = (value: string) =>
  value.split(/,(?![^()]*\))/).map((part) => part.trim())

export const parseHtmlColor = (value: string) => {
  try {
    const parsed = Color(value)
    return { hex: parsed.hex(), alpha: parsed.alpha() }
  } catch {
    return undefined
  }
}

const directions = new Map([
  ['top', 0],
  ['right', 90],
  ['bottom', 180],
  ['left', 270],
])

const gradientAngle = (direction: string) => {
  const angle = /^(-?[\d.]+)(deg|turn|rad|grad)$/.exec(direction)
  if (angle) {
    const units = { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 }
    const unit = angle[2] as keyof typeof units
    return Number(angle[1]) * units[unit]
  }

  const sides = direction.match(
    /^(?:to )(top|right|bottom|left)(?: (top|right|bottom|left))?$/,
  )
  if (!sides) return
  const first = directions.get(sides[1]) ?? 0
  const second = directions.get(sides[2])
  if (second === undefined) return first
  return (first + second + (Math.abs(first - second) > 180 ? 360 : 0)) / 2
}

const gradientFill = (image: string): AiFill | undefined => {
  const gradient = /^linear-gradient\((.*)\)$/.exec(image)
  if (!gradient) return
  const stops = splitLayers(gradient[1])
  const direction = gradientAngle(stops[0])
  if (direction !== undefined) stops.shift()
  const readStop = (stop: string) =>
    parseHtmlColor(stop.replace(/\s+[-\d.]+(?:%|px)$/g, ''))
  const from = readStop(stops[0] ?? '')
  const to = readStop(stops.at(-1) ?? '')
  if (stops.length < 2 || !from || !to) return

  const angle = ((((direction ?? 180) - 90) % 360) + 360) % 360
  return { type: 'linear', from: from.hex, to: to.hex, angle }
}

export const readSolidFill = (value: string): AiFill | undefined => {
  const color = parseHtmlColor(value)
  if (color?.alpha) return { type: 'solid', color: color.hex, alpha: color.alpha }
}

export const readBackground = (style: CSSStyleDeclaration) =>
  gradientFill(style.backgroundImage) ?? readSolidFill(style.backgroundColor)

const sides = ['top', 'right', 'bottom', 'left'] as const
type BorderSide = (typeof sides)[number]

export const readBorders = (style: CSSStyleDeclaration) => {
  const borders: { side: BorderSide; stroke: AiStroke }[] = []
  for (const side of sides) {
    const width = parseFloat(style.getPropertyValue(`border-${side}-width`))
    const color = parseHtmlColor(style.getPropertyValue(`border-${side}-color`))
    if (width > 0 && color?.alpha)
      borders.push({ side, stroke: { width, color: color.hex, alpha: color.alpha } })
  }

  const stroke = borders[0]?.stroke
  if (
    borders.length === 4 &&
    borders.every(
      ({ stroke: edge }) =>
        edge.width === stroke.width &&
        edge.color === stroke.color &&
        edge.alpha === stroke.alpha,
    )
  )
    return { stroke, dividers: [] }
  return { dividers: borders }
}

export const readRadius = (style: CSSStyleDeclaration, bounds: DOMRect) => {
  const shortest = Math.min(bounds.width, bounds.height)
  const radii = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ]
  const pixels = radii.flatMap((corner) =>
    corner.split(' ').map((length) => {
      const radius = parseFloat(length) || 0
      return length.endsWith('%') ? (radius * shortest) / 100 : radius
    }),
  )
  return Math.min(shortest / 2, ...pixels)
}

export const readShadow = (value: string): AiShadow | undefined => {
  for (const layer of splitLayers(value)) {
    if (/\binset\b/.test(layer)) continue
    const colorToken = layer.match(/(?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]+/i)?.[0]
    if (!colorToken) continue
    const color = parseHtmlColor(colorToken)
    const lengths = layer.replace(colorToken, '').trim().split(/\s+/).map(parseFloat)
    const [offsetX, offsetY, blur = 0, spread = 0] = lengths
    if (color?.alpha && Number.isFinite(offsetX) && Number.isFinite(offsetY))
      return { offsetX, offsetY, blur, spread, color: color.hex, alpha: color.alpha }
  }
}

export const readTypography = (
  style: CSSStyleDeclaration,
): Omit<AiText, 'content'> => {
  const fontSize = parseFloat(style.fontSize)
  let align: AiText['align'] = 'left'
  if (style.textAlign === 'center') align = 'center'
  else if (
    style.textAlign === 'right' ||
    (style.direction === 'rtl'
      ? style.textAlign === 'start'
      : style.textAlign === 'end')
  )
    align = 'right'

  return {
    fontSize,
    align,
    fontFamily: style.fontFamily,
    fontWeight: parseFloat(style.fontWeight) || 400,
    lineHeight: parseFloat(style.lineHeight) || fontSize * 1.2,
  }
}
