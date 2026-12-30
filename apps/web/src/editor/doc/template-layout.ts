import type { DocCreator } from 'src/editor/doc/creator'
import { MRect } from 'src/editor/geometry'

type Box = [x: number, y: number, width: number, height: number]
type Paint = string | [string, string]

export class TemplateBuilder {
  readonly doc: S.Doc
  private readonly page: S.Page

  constructor(
    readonly creator: DocCreator,
    name: string,
    background: string,
  ) {
    this.doc = creator.doc()
    const page = this.doc.graphs[this.doc.meta.pageIds[0]]
    if (page.type !== 'page') throw new Error('Template page unavailable')

    this.doc.meta.name = name
    this.page = page
    page.background = background
  }

  board(name: string, box: Box, paint: Paint, radius = 0) {
    const frame = this.creator.frame({ ...this.shape(name, box, paint), radius })
    this.creator.addChild(this.doc, this.page, frame)
    return new TemplateBoardBuilder(this, frame)
  }

  shape(name: string, [x, y, width, height]: Box, paint: Paint) {
    return {
      name,
      ...MRect.identity(width, height).shift({ x, y }).plain(),
      fills: this.fills(paint),
    }
  }

  private fills(paint: Paint) {
    if (typeof paint === 'string') return [this.creator.fillColor(paint)]
    return [
      {
        ...this.creator.fillLinear(),
        stops: paint.map((color, offset) => ({ offset, color })),
      },
    ]
  }
}

export class TemplateBoardBuilder {
  constructor(
    private readonly layout: TemplateBuilder,
    private readonly frame: S.Frame,
  ) {}

  readonly rect = (
    name: string,
    box: Box,
    paint: Paint,
    radius = 0,
    shadow = false,
  ) => {
    const { creator } = this.layout
    const shadows = shadow
      ? [
          creator.shadow({
            offsetX: 0,
            offsetY: 14,
            blur: 32,
            spread: 0,
            fill: creator.fillColor('#111840', 0.25),
          }),
        ]
      : []
    this.add(
      creator.rect({ ...this.layout.shape(name, box, paint), radius, shadows }),
    )
  }

  readonly circle = (
    name: string,
    box: Box,
    paint: Paint,
    innerRate = 0,
    opacity = 1,
  ) => {
    this.add(
      this.layout.creator.ellipse({
        ...this.layout.shape(name, box, paint),
        innerRate,
        opacity,
      }),
    )
  }

  readonly text = (
    content: string,
    box: Box,
    fontSize: number,
    color: string,
    fontWeight = 400,
  ) => {
    this.add(
      this.layout.creator.text({
        ...this.layout.shape(content, box, color),
        content,
        style: {
          align: 'left',
          fontSize,
          fontWeight,
          lineHeight: Math.round(fontSize * 1.13),
        },
      }),
    )
  }

  private add(node: S.Node) {
    this.layout.creator.addChild(this.layout.doc, this.frame, node)
  }
}
