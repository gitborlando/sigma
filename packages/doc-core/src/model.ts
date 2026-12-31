export type IXY = { x: number; y: number }

export type IMatrix = {
  a: number
  b: number
  c: number
  d: number
  tx: number
  ty: number
}
export type Matrix = IMatrix

export interface IMRect {
  width: number
  height: number
  matrix: IMatrix
  aspectRatio: number
}
export type MRect = IMRect

export type Doc = { meta: Meta; graphs: Record<string, Graph> }

export const createEmptyDoc = ({
  name = 'Untitled',
  pageName = 'Page 1',
  id = crypto.randomUUID(),
  pageId = `page_${crypto.randomUUID()}`,
}: {
  name?: string
  pageName?: string
  id?: string
  pageId?: string
} = {}): Doc => ({
  meta: { type: 'design', id, name, version: 0, pageIds: [pageId], userId: '' },
  graphs: { [pageId]: { type: 'page', id: pageId, name: pageName } },
})

export type Meta = {
  type: 'design'
  id: string
  version: number
  name: string
  pageIds: string[]
  userId: string
}

export type Graph = Page | Node

export type NodeBelong = { parentId: string; index: string }

export type Parent = Page | Frame | Group

export type Page = { type: 'page'; id: string; name: string; background?: string }

export type Node = Frame | Group | Rect | Ellipse | Line | Path | Text

export type Point = {
  id: string
  type: 'point'
  symmetric: 'angle' | 'complete' | 'none'
  x: number
  y: number
  radius: number
  in?: IXY
  out?: IXY
  isStart?: boolean
  isEnd?: boolean
}

export type NodeMeta = {
  id: string
  name: string
  belong: NodeBelong
  type: 'node'
  lock: boolean
  visible: boolean
} & MRect

export type NodeEffect = {
  opacity: number
  /** 0: none, 1: horizontal, 2: vertical, 3: both */
  flip: 0 | 1 | 2 | 3
  fills: Fill[]
  stroke: Stroke
  blurs: any[]
  shadows: Shadow[]
  outline?: Outline
}

export type NodeLike = NodeMeta & NodeEffect

export type Frame = NodeLike & {
  variant: 'frame'
  radius: number
  strokeSide: StrokeSide
}

export type Group = NodeLike & { variant: 'group' }

export type VectorLike = { points: Point[] }

export type Vector = Extract<Node, VectorLike>

export type Rect = NodeLike & {
  variant: 'rect'
  radius: number
  strokeSide: StrokeSide
}

export type Ellipse = NodeLike & {
  variant: 'ellipse'
  innerRate: number
  startAngle: number
  sweepAngle: number
}

export type Line = NodeLike & VectorLike & { variant: 'line' }

export type Path = NodeLike &
  VectorLike & { variant: 'path'; fillRule?: 'nonzero' | 'evenodd' }

export type Text = NodeLike & {
  variant: 'text'
  content: string
  style: {
    align: 'left' | 'center' | 'right'
    fontFamily: string | string[]
    fontSize: number
    fontStyle: 'normal' | 'italic' | 'oblique'
    fontWeight: 'normal' | 'bold' | 'bolder' | 'lighter' | number
    letterSpacing: number
    lineHeight: number
    decoration?: TextDecoration
  }
}

export type Fill = FillColor | FillLinear | FillImage

export type FillMeta = { visible: boolean; alpha: number }

export type FillColor = FillMeta & { type: 'color'; color: string }

export type FillLinear = FillMeta & {
  type: 'linear'
  start: IXY
  end: IXY
  stops: { offset: number; color: string }[]
}

export type FillImage = FillMeta & { type: 'image'; url: string; matrix: number[] }

export type StrokeCap = 'butt' | 'round' | 'square'
export type StrokeJoin = 'bevel' | 'round' | 'miter'

export type Stroke = {
  visible: boolean
  width: number
  align: 'inner' | 'center' | 'outer'
  fills: Fill[]
  style: 'solid' | 'dashed'
  dash: number
  gap: number
  cap: StrokeCap
  join: StrokeJoin
}

export type StrokeSide =
  | { type: 'all' | 'top' | 'bottom' | 'left' | 'right' }
  | { type: 'custom'; top: number; bottom: number; left: number; right: number }

export type Shadow = {
  visible: boolean
  offsetX: number
  offsetY: number
  blur: number
  spread: number
  fill: Fill
}

export type Outline = { width: number; color: string }

export type TextDecoration = {
  style: 'none' | 'underline'
  width: number
  color: string
}
