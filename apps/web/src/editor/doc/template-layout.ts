import type { DocCreator } from 'src/editor/doc/creator'
import { MRect } from 'src/editor/geometry'

type Box = [x: number, y: number, width: number, height: number]
type Paint = string | [string, string]

export function templateLayout(
  creator: DocCreator,
  name: string,
  background: string,
) {
  const doc = creator.doc()
  const page = doc.graphs[doc.meta.pageIds[0]]
  if (page.type !== 'page') throw new Error('Template page unavailable')
  doc.meta.name = name
  page.background = background

  const geometry = ([x, y, width, height]: Box) =>
    MRect.identity(width, height).shift({ x, y }).plain()
  const fills = (paint: Paint) => {
    if (typeof paint === 'string') return [creator.fillColor(paint)]
    return [
      {
        ...creator.fillLinear(),
        stops: paint.map((color, offset) => ({ offset, color })),
      },
    ]
  }

  return {
    doc,
    board: (name: string, box: Box, paint: Paint, radius = 0) => {
      const frame = creator.frame({
        name,
        ...geometry(box),
        fills: fills(paint),
        radius,
      })
      creator.addChild(doc, page, frame)
      const add = (node: S.Node) => creator.addChild(doc, frame, node)

      return {
        rect: (name: string, box: Box, paint: Paint, radius = 0, shadow = false) => {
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
          add(
            creator.rect({
              name,
              ...geometry(box),
              fills: fills(paint),
              radius,
              shadows,
            }),
          )
        },
        circle: (name: string, box: Box, paint: Paint, innerRate = 0, opacity = 1) =>
          add(
            creator.ellipse({
              name,
              ...geometry(box),
              fills: fills(paint),
              innerRate,
              opacity,
            }),
          ),
        text: (
          content: string,
          box: Box,
          fontSize: number,
          color: string,
          fontWeight = 400,
        ) =>
          add(
            creator.text({
              name: content,
              content,
              ...geometry(box),
              fills: fills(color),
              style: {
                align: 'left',
                fontSize,
                fontWeight,
                lineHeight: Math.round(fontSize * 1.13),
              },
            }),
          ),
      }
    },
  }
}
