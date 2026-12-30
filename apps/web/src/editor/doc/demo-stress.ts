import type { DocCreator } from 'src/editor/doc/creator'
import { MRect } from 'src/editor/geometry'

export const largeBoardTitle = '大画板性能与精度压测'

const columns = 8
const rows = 6
const boardColumns = 10
const boardRows = 10

const colors = ['#5c54d8', '#078d81', '#d15a45', '#387ab8']

const layout = (x: number, y: number, width: number, height: number) =>
  MRect.identity(width, height).shift({ x, y }).plain()

const dashboard = (c: DocCreator, i: number) => {
  const accent = colors[i % colors.length]
  const card = c.frame({
    name: `仪表盘 ${i + 1}`,
    ...layout(
      24 + (i % columns) * 296,
      48 + Math.floor(i / columns) * 258,
      272,
      230,
    ),
    radius: 16,
  })
  const fill = (color: string) => [c.fillColor(color)]
  const nodes = [
    c.rect({
      ...layout(12, 12, 248, 54),
      radius: 10,
      fills: fill(accent),
      opacity: 0.16,
    }),
    c.rect({
      ...layout(116, 28, 136, 48),
      radius: 10,
      fills: fill(accent),
      opacity: 0.24,
    }),
    c.rect({
      ...layout(210, 20, 33, 30),
      radius: 8,
      fills: fill(accent),
      opacity: 0.65,
      shadows: [
        c.shadow({
          offsetX: -3,
          offsetY: 2,
          blur: 4,
          fill: c.fillColor('#c44976', 0.5),
        }),
        c.shadow({
          offsetX: 5,
          offsetY: 5,
          blur: 6,
          fill: c.fillColor('#286fa4', 0.5),
        }),
      ],
    }),
    c.text({
      content: `仪表盘 ${i + 1} · Metrics\n趋势更新 👩🏽‍🚀`,
      ...layout(22, 18, 174, 44),
      style: { align: 'left', fontSize: 15, lineHeight: 19 },
    }),
    c.path({
      name: '贝塞尔趋势图',
      ...layout(22, 86, 145, 60),
      fills: [],
      stroke: c.solidStroke(accent, 3),
      points: [
        c.point({ x: 0, y: 50, isStart: true, out: { x: 18, y: 46 } }),
        c.point({ x: 48, y: 25, in: { x: 34, y: 25 }, out: { x: 72, y: 32 } }),
        c.point({ x: 91, y: 40, in: { x: 78, y: 40 }, out: { x: 111, y: 39 } }),
        c.point({ x: 144, y: 5 + (i % 5) * 4, in: { x: 128, y: 3 } }),
      ],
    }),
    c.ellipse({
      ...layout(181, 86, 60, 60),
      startAngle: -90,
      sweepAngle: 190 + (i % 7) * 20,
      innerRate: 0.7,
      fills: fill(accent),
    }),
    ...Array.from({ length: 8 }, (_, j) => {
      const height = 10 + ((i + j * 7) % 21)
      return c.rect({
        ...layout(22 + j * 15, 192 - height, 10, height),
        radius: 3,
        fills: fill(accent),
        opacity: 0.3 + j * 0.07,
      })
    }),
    c.text({
      content: '过去 7 天',
      ...layout(18, 200, 124, 20),
      style: { align: 'left' },
    }),
    c.text({ content: `${42 + i}%`, ...layout(180, 154, 62, 20) }),
  ]
  return { card, nodes }
}

const precisionCases = (c: DocCreator) => {
  const x = 25312
  const fill = (color: string) => [c.fillColor(color)]
  const title = (content: string, y: number) =>
    c.text({
      name: content,
      content,
      ...layout(x, y, 490, 28),
      style: { align: 'left', fontSize: 18, lineHeight: 25 },
    })
  const contour = (corners: [number, number][]) =>
    corners.map(([x, y], i) =>
      c.point({ x, y, isStart: i === 0, isEnd: i === corners.length - 1 }),
    )

  return [
    title('高曲率贝塞尔与 evenodd 孔洞', 32),
    c.path({
      name: '波浪闭合曲线',
      ...layout(x + 6, 76, 188, 134),
      fills: fill(colors[0]),
      points: [
        c.point({ x: 6, y: 66, isStart: true, out: { x: 6, y: 0 } }),
        c.point({ x: 90, y: 28, in: { x: 62, y: 0 }, out: { x: 118, y: 56 } }),
        c.point({ x: 181, y: 60, in: { x: 182, y: 0 }, out: { x: 182, y: 130 } }),
        c.point({ x: 92, y: 103, in: { x: 118, y: 132 }, out: { x: 60, y: 72 } }),
        c.point({ x: 6, y: 66, in: { x: 7, y: 134 }, isEnd: true }),
      ],
    }),
    c.path({
      name: '复合闭合路径 · 点击孔内和孔边',
      ...layout(x + 224, 76, 184, 130),
      fills: fill(colors[1]),
      points: [
        ...contour([
          [0, 0],
          [184, 0],
          [184, 130],
          [0, 130],
          [0, 0],
        ]),
        ...contour([
          [92, 18],
          [150, 65],
          [92, 112],
          [34, 65],
          [92, 18],
        ]),
      ],
    }),
    title('尖角虚线与外／中／内粗描边', 252),
    {
      ...c.line({
        name: 'Z 字尖角虚线',
        fills: [],
        stroke: c.stroke({
          join: 'miter',
          cap: 'butt',
          width: 14,
          style: 'dashed',
          dash: 68,
          gap: 10,
          fills: fill(colors[2]),
        }),
        points: [
          c.point({ x: 12, y: 18, isStart: true }),
          c.point({ x: 150, y: 18 }),
          c.point({ x: 20, y: 90 }),
          c.point({ x: 153, y: 90 }),
        ],
      }),
      ...layout(x + 8, 300, 168, 106),
    },
    ...(['outer', 'center', 'inner'] as const).map((align, i) =>
      c.rect({
        name: ['外描边', '居中描边', '内描边'][i],
        ...layout(x + 213 + i * 94, 315, 60, 62),
        fills: fill('#e1e9fd'),
        stroke: c.stroke({ width: 13, align, fills: fill(colors[3]) }),
      }),
    ),
    title('玻璃卡片与三层独立阴影', 464),
    ...Array.from({ length: 14 }, (_, i) =>
      c.rect({
        ...layout(x + 5 + i * 29, 510, 29, 155),
        fills: fill(colors[i % colors.length]),
      }),
    ),
    c.rect({
      name: '55% 玻璃卡片',
      ...layout(x + 78, 538, 248, 98),
      radius: 17,
      opacity: 0.55,
      fills: fill('#ffffff'),
      shadows: [
        c.shadow({
          offsetX: -16,
          offsetY: -10,
          blur: 6,
          fill: c.fillColor('#ea327b'),
        }),
        c.shadow({ offsetX: 20, offsetY: 3, blur: 8, fill: c.fillColor('#0cf4c0') }),
        c.shadow({
          offsetX: 0,
          offsetY: 22,
          blur: 10,
          fill: c.fillColor('#342cc8'),
        }),
      ],
    }),
    title('多语种密集文本 · 左／中／右对齐', 720),
    ...(['left', 'center', 'right'] as const).flatMap((align, i) => {
      const textX = x + i * 156
      return [
        c.rect({
          ...layout(textX, 768, 146, 146),
          radius: 9,
          fills: fill('#eaf0fa'),
        }),
        c.text({
          name: `${align} 对齐`,
          content:
            'Pneumonoultramicroscopicsilicovolcanoconiosis\n中文，标点。こんにちは！\n👨‍👩‍👧‍👦 👩🏽‍🚀',
          ...layout(textX + 7, 778, 132, 116),
          style: { align, fontSize: 14, lineHeight: 19 },
        }),
      ]
    }),
  ]
}

export const createLargeBoardStressDemo = (c: DocCreator) => {
  const doc = c.doc()
  const page = c.page()
  page.id = 'page_large_board_stress'
  page.name = '压测画板'
  doc.meta.id = 'large-board-stress'
  doc.meta.name = largeBoardTitle
  doc.meta.pageIds = [page.id]
  doc.graphs = { [page.id]: page }

  let nodeNumber = 0
  const add = (parent: S.Parent, node: S.Node) => {
    node.id = `stress-${++nodeNumber}`
    if ('points' in node)
      node.points.forEach((point, i) => (point.id = `${node.id}-point-${i}`))
    c.addChild(doc, parent, node)
  }
  for (let boardIndex = 0; boardIndex < boardColumns * boardRows; boardIndex++) {
    const board = c.frame({
      name: `高密度画板 #${boardIndex + 1}`,
      ...layout(
        32 + (boardIndex % boardColumns) * 2520,
        32 + Math.floor(boardIndex / boardColumns) * 1720,
        2400,
        1600,
      ),
      fills: [c.fillColor('#edf0f7')],
    })
    add(page, board)
    for (let i = 0; i < columns * rows; i++) {
      const { card, nodes } = dashboard(c, i)
      add(board, card)
      nodes.forEach((node) => add(card, node))
    }
    add(
      board,
      c.rect({
        name: '拖拽测试块 · 矩形',
        ...layout(1122, 760, 64, 44),
        radius: 8,
        fills: [c.fillColor('#ffbc26')],
      }),
    )
    add(
      board,
      c.ellipse({
        name: '拖拽测试块 · 圆形',
        ...layout(1215, 810, 48, 48),
        fills: [c.fillColor('#f04a78')],
      }),
    )
  }
  precisionCases(c).forEach((node) => add(page, node))
  return doc
}
