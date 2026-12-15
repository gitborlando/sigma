import type { DocCreator } from 'src/editor/doc/creator'
import {
  createLargeBoardStressDemo,
  largeBoardTitle,
} from 'src/editor/doc/demo-stress'
import { mock_doc } from 'src/editor/doc/mock'
import { MRect } from 'src/editor/geometry'

export type EditorDemo = {
  id: string
  title: string
  description: string
  create: (docCreator: DocCreator) => S.Doc
}

function layout(x: number, y: number, width: number, height: number) {
  return MRect.identity(width, height).shift({ x, y }).plain()
}

const alignments = ['inner', 'center', 'outer'] as const

function createRenderLab(c: DocCreator) {
  const doc = c.doc()
  const page = doc.graphs[doc.meta.pageIds[0]] as S.Page
  doc.meta.name = '渲染与命中测试实验室'
  page.name = '渲染实验室'

  const label = (content: string, x: number, y: number, width = 860) =>
    c.text({
      name: content,
      content,
      ...layout(x, y, width, 24),
      style: { align: 'left', fontSize: 16, lineHeight: 24 },
      fills: [c.fillColor('#636678')],
    })
  const color = (value: string) => [c.fillColor(value)]
  const purple = '#7c5ce7'
  const mint = '#25ae94'
  const coral = '#eb725d'

  const shapes = [
    label('形状与命中 · 点击形状、扇环空心处和文字空白', 36, 24),
    c.rect({ name: '普通矩形', ...layout(36, 62, 92, 82), fills: color(purple) }),
    c.rect({
      name: '圆角矩形',
      ...layout(152, 62, 92, 82),
      radius: 24,
      fills: color(mint),
    }),
    c.ellipse({
      name: '椭圆扇环',
      ...layout(268, 62, 104, 82),
      innerRate: 0.45,
      startAngle: 20,
      sweepAngle: 260,
      fills: color(coral),
    }),
    c.path({
      name: '闭合贝塞尔曲线',
      ...layout(400, 62, 100, 86),
      fills: color('#3189e5'),
      points: [
        c.point({ x: 5, y: 53, isStart: true, out: { x: 0, y: 3 } }),
        c.point({ x: 90, y: 21, in: { x: 62, y: -6 }, out: { x: 110, y: 54 } }),
        c.point({ x: 5, y: 53, in: { x: 39, y: 101 }, isEnd: true }),
      ],
    }),
    {
      ...c.line({
        name: '粗描边折线',
        fills: [],
        stroke: c.solidStroke('#b36bd1', 12),
        points: [
          c.point({ x: 6, y: 56, isStart: true }),
          c.point({ x: 40, y: 14 }),
          c.point({ x: 75, y: 52 }),
          c.point({ x: 108, y: 8 }),
        ],
      }),
      ...layout(520, 68, 115, 65),
    },
    c.text({
      name: '中英文与 emoji 断行',
      content: '你好，Sigma 👩🏽‍🚀\nCanvas 原生断行\nFamily 👨‍👩‍👧‍👦',
      ...layout(664, 60, 200, 84),
      style: { align: 'left', fontSize: 18, lineHeight: 26 },
      fills: color('#636678'),
    }),
  ]
  const effects = [
    label('透明度与阴影 · 对比半透明色块、双层阴影和内／中／外描边', 36, 184),
    c.rect({
      name: '蓝色衬底',
      ...layout(36, 222, 88, 68),
      radius: 10,
      fills: color('#3189e5'),
    }),
    c.rect({
      name: '50% 半透明',
      ...layout(65, 241, 88, 68),
      radius: 10,
      fills: color(coral),
      opacity: 0.5,
    }),
    c.rect({
      name: '半透明与双层阴影',
      ...layout(199, 222, 104, 78),
      radius: 14,
      fills: color(purple),
      opacity: 0.65,
      shadows: [
        c.shadow({
          offsetX: -11,
          offsetY: 8,
          blur: 5,
          fill: c.fillColor(coral, 0.85),
        }),
        c.shadow({
          offsetX: 16,
          offsetY: 12,
          blur: 8,
          fill: c.fillColor('#3189e5', 0.9),
        }),
      ],
    }),
    ...alignments.map((align, i) =>
      c.rect({
        name: ['内描边', '居中描边', '外描边'][i],
        ...layout(372 + i * 130, 228, 76, 68),
        radius: 8,
        fills: color('#e8e3ff'),
        stroke: c.stroke({ width: 12, align, fills: color(purple) }),
      }),
    ),
  ]
  const frame = c.frame({
    name: '大画板 · 拖动小图形，斜向平移',
    ...layout(36, 382, 860, 480),
    fills: color('#f0f2f8'),
  })
  const frameChildren = [
    c.rect({
      name: '半透明紫色块',
      ...layout(68, 56, 356, 240),
      radius: 24,
      opacity: 0.48,
      fills: color(purple),
    }),
    c.rect({
      name: '半透明绿色块',
      ...layout(254, 124, 412, 238),
      radius: 20,
      opacity: 0.52,
      fills: color(mint),
    }),
    c.ellipse({
      name: '半透明橙色块',
      ...layout(512, 172, 260, 198),
      opacity: 0.52,
      fills: color(coral),
    }),
    c.rect({
      name: '拖动小矩形',
      ...layout(319, 184, 32, 28),
      radius: 6,
      fills: color('#fff'),
    }),
    c.ellipse({
      name: '拖动小圆形',
      ...layout(376, 218, 24, 24),
      fills: color('#252340'),
    }),
  ]
  for (const node of [
    ...shapes,
    ...effects,
    label('大画板 · 拖动小图形测试局部重绘，斜向平移观察色块边缘', 36, 341),
    frame,
  ]) {
    c.addChild(doc, page, node)
  }
  for (const node of frameChildren) c.addChild(doc, frame, node)
  return doc
}

export const EDITOR_DEMOS: EditorDemo[] = [
  {
    id: 'render-hittest-lab',
    title: '渲染与命中测试实验室',
    description: '检查形状和文字命中、多层阴影、局部重绘与画布平移。',
    create: createRenderLab,
  },
  {
    id: 'large-board-stress',
    title: largeBoardTitle,
    description:
      '100 个大画板的极限压测。拖动测试块、斜向平移，或在最右侧检验路径、阴影与文本命中。',
    create: createLargeBoardStressDemo,
  },
  {
    id: 'basic-shapes',
    title: '基础形状',
    description: '在矩形、三角形和五边形上练习选择与编辑。',
    create: mock_doc,
  },
]

export const getEditorDemo = (id: string | undefined) =>
  EDITOR_DEMOS.find((demo) => demo.id === id)
