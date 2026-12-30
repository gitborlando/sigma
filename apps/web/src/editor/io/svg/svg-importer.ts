import { Service, inject } from '@gitborlando/di-service'
import { DocCreator } from 'src/editor/doc/creator'
import { OrderKey } from 'src/editor/doc/order-key'
import { Matrix } from 'src/editor/geometry'
import { normalizeVectorPath } from 'src/editor/geometry/path'
import { GraphicAsset } from 'src/editor/io/graphic-asset'
import { SvgDocument } from 'src/editor/io/svg/svg-document'
import { SvgPaint, type SvgStyle } from 'src/editor/io/svg/svg-paint'
import { SvgPathParser } from 'src/editor/io/svg/svg-path-parser'
import type { ImportedGraphic, SvgBox } from 'src/editor/io/types'

type SvgContext = {
  matrix: Matrix
  style: SvgStyle
  gradients: Map<string, Element>
}

export class SvgImporter extends Service {
  constructor(private readonly creator = inject(DocCreator)) {
    super()
  }

  parse(markup: string, name: string): ImportedGraphic | undefined {
    const root = SvgDocument.parse(markup)
    if (!root) {
      console.warn('SVG import skipped: invalid document')
      return
    }

    if (!SvgDocument.needsFallback(root)) {
      try {
        const native = this.native(root, name)
        if (native) return native
      } catch {
        // An unsupported property must not leave a partially imported illustration.
      }
    }
    return this.fallback(SvgDocument.sanitize(root), name)
  }

  private native(element: Element, name: string): ImportedGraphic | undefined {
    const { box, width, height } = SvgDocument.readViewport(element)
    const gradients = new Map(
      Array.from(element.querySelectorAll('linearGradient[id]'), (gradient) => [
        gradient.id,
        gradient,
      ]),
    )
    const children: S.Node[] = []
    const matrix = SvgDocument.viewMatrix(element, box, width, height)
    this.walk(element, { matrix, gradients, style: SvgPaint.defaultStyle }, children)
    if (!children.length) return

    const bounds =
      width > 0 && height > 0 ? { x: 0, y: 0, width, height } : this.bounds(children)
    const scale = GraphicAsset.fitImportScale(bounds.width, bounds.height)
    const shift = Matrix.identity()
      .translate(-bounds.x, -bounds.y)
      .scale(scale, scale)
    const root = this.creator.frame({
      name,
      width: bounds.width * scale,
      height: bounds.height * scale,
      fills: [],
    })
    const childIndexes = OrderKey.manyBetween(null, null, children.length)
    children.forEach((child, index) => {
      child.matrix = Matrix.of(child.matrix).prepend(shift).plain()
      child.belong = { parentId: root.id, index: childIndexes[index] }
    })
    return { root, children, svg: true }
  }

  private bounds(children: S.Node[]): SvgBox {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity
    for (const child of children) {
      const matrix = Matrix.of(child.matrix)
      for (const dx of [0, child.width])
        for (const dy of [0, child.height]) {
          const { x, y } = matrix.applyXY({ x: dx, y: dy })
          left = Math.min(left, x)
          top = Math.min(top, y)
          right = Math.max(right, x)
          bottom = Math.max(bottom, y)
        }
    }
    return { x: left, y: top, width: right - left || 1, height: bottom - top || 1 }
  }

  private walk(
    element: Element,
    parent: SvgContext,
    children: S.Node[],
    nested = false,
  ) {
    if (SvgDocument.isIgnored(element)) return
    const property = SvgPaint.readProperties(element)
    if (property('display') === 'none') return
    const style = SvgPaint.inheritStyle(parent.style, property)
    if (!style.opacity) return
    const matrix = parent.matrix
      .clone()
      .append(SvgDocument.parseTransform(property('transform')))
    if (nested && element.localName === 'svg') this.nestedViewport(element, matrix)
    const context = { ...parent, matrix, style }
    this.checkProperties(element, property)

    if (element.localName === 'svg' || element.localName === 'g') {
      for (const child of element.children) this.walk(child, context, children, true)
    } else if (SvgDocument.isShape(element) && style.visibility === 'visible') {
      const node = this.shape(element, context)
      if (node) children.push(node)
    } else if (!SvgDocument.isShape(element))
      throw new Error('Unsupported SVG element')
  }

  private checkProperties(
    element: Element,
    property: ReturnType<typeof SvgPaint.readProperties>,
  ) {
    const unsupported = [
      'filter',
      'mask',
      'clip-path',
      'vector-effect',
      'marker-start',
      'marker-mid',
      'marker-end',
      'stroke-dashoffset',
      'paint-order',
      'mix-blend-mode',
    ]
    if (
      unsupported.some(
        (name) => !['', 'none', 'normal', '0', '0px'].includes(property(name)),
      )
    )
      throw new Error('Unsupported SVG presentation property')
    if (
      !['svg', 'g'].includes(element.localName) &&
      Array.from(element.children).some((child) => !SvgDocument.isIgnored(child))
    )
      throw new Error('Unsupported SVG child element')
  }

  private nestedViewport(element: Element, matrix: Matrix) {
    const { box, width, height } = SvgDocument.readViewport(element)
    // Nested SVG clips by default; the native importer only flattens unclipped viewports.
    if (SvgPaint.readProperties(element)('overflow') !== 'visible')
      throw new Error('Clipped SVG viewport')
    matrix.append(
      Matrix.identity().translate(
        SvgDocument.parseLength(element.getAttribute('x')),
        SvgDocument.parseLength(element.getAttribute('y')),
      ),
    )
    matrix.append(SvgDocument.viewMatrix(element, box, width, height))
  }

  private shape(element: Element, context: SvgContext) {
    const property = SvgPaint.readProperties(element)
    const length = (name: string, fallback = 0) =>
      SvgDocument.parseLength(property(name), fallback)
    const name = element.id || element.localName
    switch (element.localName) {
      case 'rect':
        return this.rectangle(context, name, length)
      case 'circle':
        return this.ellipse(
          context,
          name,
          length('cx'),
          length('cy'),
          length('r'),
          length('r'),
        )
      case 'ellipse':
        return this.ellipse(
          context,
          name,
          length('cx'),
          length('cy'),
          length('rx'),
          length('ry'),
        )
      case 'text':
        return this.text(element, context, name, length('x'), length('y'))
      case 'path':
        return this.path(context, name, element.getAttribute('d') ?? '')
      case 'line':
        return this.path(
          { ...context, style: { ...context.style, fill: 'none' } },
          name,
          `M${length('x1')} ${length('y1')}L${length('x2')} ${length('y2')}`,
        )
      default: {
        const coordinates = SvgPathParser.parseNumbers(
          element.getAttribute('points') ?? '',
        )
        if (coordinates.length < 4 || coordinates.length % 2) return
        return this.path(
          context,
          name,
          `M${coordinates.join(' ')}${element.localName === 'polygon' ? 'Z' : ''}`,
        )
      }
    }
  }

  private options(context: SvgContext, name: string, box: SvgBox) {
    const { x, y, width, height } = box
    const matrix = context.matrix.clone().append(Matrix.identity().translate(x, y))
    if (![width, height, ...matrix.tuple()].every(Number.isFinite))
      throw new Error('Invalid SVG geometry')
    return {
      name,
      width,
      height,
      matrix: matrix.plain(),
      opacity: context.style.opacity,
      ...SvgPaint.parsePaints(context.style, box, context.gradients, this.creator),
    }
  }

  private rectangle(
    context: SvgContext,
    name: string,
    length: (name: string, fallback?: number) => number,
  ) {
    const width = length('width'),
      height = length('height')
    if (width <= 0 || height <= 0) return
    const x = length('x'),
      y = length('y')
    const rx = Math.min(width / 2, Math.max(0, length('rx', length('ry'))))
    const ry = Math.min(height / 2, Math.max(0, length('ry', length('rx'))))
    if (!rx || !ry || rx === ry)
      return this.creator.rect({
        ...this.options(context, name, { x, y, width, height }),
        radius: rx && ry,
      })

    const right = x + width,
      bottom = y + height
    const arc = `A${rx} ${ry} 0 0 1`
    return this.path(
      context,
      name,
      `M${x + rx} ${y}H${right - rx}${arc} ${right} ${y + ry}V${bottom - ry}${arc} ${right - rx} ${bottom}H${x + rx}${arc} ${x} ${bottom - ry}V${y + ry}${arc} ${x + rx} ${y}Z`,
    )
  }

  private ellipse(
    context: SvgContext,
    name: string,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
  ) {
    if (rx <= 0 || ry <= 0) return
    return this.creator.ellipse(
      this.options(context, name, {
        x: cx - rx,
        y: cy - ry,
        width: 2 * rx,
        height: 2 * ry,
      }),
    )
  }

  private path(context: SvgContext, name: string, source: string) {
    const parsed = SvgPathParser.parse(source, this.creator.point)
    if (parsed.length < 2) return
    const { points, ...box } = normalizeVectorPath(parsed)
    const fillRule = context.style['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero'
    return this.creator.path({
      ...this.options(context, name, box),
      points,
      fillRule,
    })
  }

  private text(
    element: Element,
    context: SvgContext,
    name: string,
    x: number,
    y: number,
  ) {
    const content = element.textContent?.trim().replace(/\s+/g, ' ')
    if (!content) return
    const { style } = context
    const fontSize = SvgDocument.parseLength(style['font-size'], 16)
    if (fontSize <= 0) return

    const fontFamily = style['font-family']
    const weight = style['font-weight']
    const fontWeight = Number(
      ({ normal: '400', bold: '700' } as Record<string, string>)[weight] ?? weight,
    )
    if (!Number.isFinite(fontWeight)) throw new Error('Unsupported SVG font weight')
    const measure = document.createElement('canvas').getContext('2d')!
    measure.font = `${fontWeight} ${fontSize}px ${fontFamily}`
    const metrics = measure.measureText(content)
    const width = Math.max(1, Math.ceil(metrics.width) + 1)
    const anchor = style['text-anchor']
    const alignment: Partial<Record<string, S.Text['style']['align']>> = {
      middle: 'center',
      end: 'right',
    }
    const align = Object.hasOwn(alignment, anchor)
      ? (alignment[anchor] ?? 'left')
      : 'left'
    if (align === 'center') x -= width / 2
    if (align === 'right') x -= width
    const ascent = metrics.fontBoundingBoxAscent || fontSize * 0.8
    const box = { x, y: y - ascent, width, height: fontSize }
    return this.creator.text({
      ...this.options(context, name, box),
      content,
      style: { fontSize, fontFamily, fontWeight, lineHeight: fontSize, align },
    })
  }

  private fallback(element: Element, name: string): ImportedGraphic | undefined {
    if (
      !Array.from(
        element.querySelectorAll(
          'path,rect,circle,ellipse,line,polyline,polygon,text,use,image',
        ),
      ).some((shape) => !shape.closest('defs,mask,clipPath,pattern,symbol,marker'))
    ) {
      console.warn('SVG import skipped: no renderable elements after sanitization')
      return
    }
    let width = 300,
      height = 150
    try {
      const viewport = SvgDocument.readViewport(element)
      width = viewport.width || width
      height = viewport.height || height
    } catch {
      // CSS-relative dimensions have no parent viewport in an image.
    }
    element.setAttribute('width', String(width))
    element.setAttribute('height', String(height))
    const markup = new XMLSerializer().serializeToString(element)
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
    const scale = GraphicAsset.fitImportScale(width, height)
    const root = this.creator.rect({
      name,
      width: width * scale,
      height: height * scale,
      fills: [this.creator.fillImage(url)],
    })
    return { root, children: [], svg: true }
  }
}
