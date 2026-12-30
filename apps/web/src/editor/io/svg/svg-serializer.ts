import { escape } from 'es-toolkit'
import { Matrix } from 'src/editor/geometry'
import { VectorPath } from 'src/editor/geometry/path'
import { SvgShape } from 'src/editor/io/svg/svg-shape'
import type { SvgExportOptions } from 'src/editor/io/types'
import type { Elem } from 'src/editor/render/elem/elem'

const attr = SvgShape.escapeAttribute

export class SvgSerializer {
  private readonly defs: string[] = []

  constructor(private readonly options: SvgExportOptions) {}

  serialize(): string {
    const { roots, bounds, background } = this.options
    const { x, y, width, height } = bounds
    const backdrop = background
      ? `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill=${attr(background)}/>`
      : ''
    const content = roots.map((root) => this.serializeElem(root, true)).join('')
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}"><defs>${this.defs.join('')}</defs>${backdrop}${content}</svg>`
  }

  private addDef(build: (id: string) => string) {
    const id = `paint-${this.defs.length}`
    this.defs.push(build(id))
    return `url(#${id})`
  }

  private serializeElem(elem: Elem, root = false): string {
    const { node } = elem
    if (elem.hidden || !node.visible) return ''

    const shape =
      node.variant === 'text'
        ? this.serializeText(node)
        : (attrs: string) => SvgShape.serialize(node, attrs)
    const fillRule = VectorPath.fillRule(node)
    const clip = () =>
      this.addDef(
        (id) =>
          `<clipPath id="${id}">${shape(`clip-rule="${fillRule}"`)}</clipPath>`,
      )
    const fillLayers = node.fills
      .filter((fill) => fill.visible)
      .map((fill) => {
        if (fill.type === 'image') {
          const { width, height } = node
          return `<image href=${attr(this.options.imageUrl(fill))} width="${width}" height="${height}" preserveAspectRatio="xMinYMin slice" clip-path=${attr(clip())} opacity=${attr(fill.alpha)}/>`
        }
        return shape(
          `fill=${attr(this.serializePaint(fill, node))} fill-opacity=${attr(fill.alpha)} fill-rule="${fillRule}"`,
        )
      })
    const strokes = this.serializeStrokes(node, shape)
    const shadow = this.serializeShadows(node)
    const children = elem.children.map((child) => this.serializeElem(child)).join('')
    const content =
      elem.clip && children
        ? `<g clip-path=${attr(clip())}>${children}</g>`
        : children
    const matrix = Matrix.of(root ? elem.globalMatrix : elem.renderMatrix)
      .tuple()
      .join(' ')
    return `<g transform="matrix(${matrix})"><g opacity=${attr(node.opacity ?? 1)}${shadow}>${fillLayers.join('')}${strokes}</g>${content}</g>`
  }

  private serializePaint(
    fill: S.FillColor | S.FillLinear,
    { width, height }: S.Node,
  ) {
    if (fill.type === 'color') return fill.color

    return this.addDef((id) => {
      const { start, end } = fill
      const stops = fill.stops
        .map(
          ({ offset, color }) =>
            `<stop offset=${attr(offset)} stop-color=${attr(color)}/>`,
        )
        .join('')
      return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${start.x * width}" y1="${start.y * height}" x2="${end.x * width}" y2="${end.y * height}">${stops}</linearGradient>`
    })
  }

  private serializeShadows(node: S.Node) {
    const shadows = node.shadows.flatMap(
      ({ visible, fill, offsetX, offsetY, blur }, index) => {
        if (!visible || !fill.visible || fill.type !== 'color') return []

        const name = `shadow-${index}`
        const primitives = `<feGaussianBlur in="SourceAlpha" stdDeviation="${blur / 2}"/><feOffset dx="${offsetX}" dy="${offsetY}" result="offset-${index}"/><feFlood flood-color=${attr(fill.color)} flood-opacity=${attr(fill.alpha)}/><feComposite in2="offset-${index}" operator="in" result="${name}"/>`
        return [{ name, primitives }]
      },
    )
    if (!shadows.length) return ''

    const primitives = shadows.map((shadow) => shadow.primitives).join('')
    const merges = shadows
      .map((shadow) => `<feMergeNode in="${shadow.name}"/>`)
      .join('')
    const filter = this.addDef(
      (id) =>
        `<filter id="${id}" x="-100%" y="-100%" width="300%" height="300%">${primitives}<feMerge>${merges}<feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    )
    return ` filter=${attr(filter)}`
  }

  private serializeStrokes(node: S.Node, shape: (attrs: string) => string) {
    const { stroke } = node
    if (!stroke.visible || stroke.width <= 0) return ''

    const dash =
      stroke.style === 'dashed'
        ? ` stroke-dasharray="${stroke.dash} ${stroke.gap}"`
        : ''
    return stroke.fills
      .map((fill) => {
        if (!fill.visible || fill.type === 'image') return ''
        const paint = this.serializePaint(fill, node)
        return shape(
          `fill="none" stroke=${attr(paint)} stroke-width="${stroke.width}" stroke-opacity="${fill.alpha}" stroke-linecap="${stroke.cap}" stroke-linejoin="${stroke.join}"${dash}`,
        )
      })
      .join('')
  }

  private serializeText(node: S.Text) {
    const { content, width, style } = node
    const {
      fontFamily,
      fontSize,
      fontStyle,
      fontWeight,
      letterSpacing,
      lineHeight,
    } = style
    const spans = this.options.textBreaker
      .breakText(content, width, style)
      .map(({ start, text }, index) => {
        const escapedText = escape(
          text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ''),
        )
        return `<tspan x="${start}" y="${index * lineHeight}">${escapedText}</tspan>`
      })
      .join('')
    const decoration =
      style.decoration?.style === 'underline' ? ' text-decoration="underline"' : ''
    return (attributes: string) =>
      `<text font-family=${attr(fontFamily.toString())} font-size="${fontSize}" font-style="${fontStyle}" font-weight="${fontWeight}" letter-spacing="${letterSpacing}" dominant-baseline="text-before-edge" xml:space="preserve"${decoration} ${attributes}>${spans}</text>`
  }
}
