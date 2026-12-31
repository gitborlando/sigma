import { z } from 'zod'
import { DocIntegrity } from '#doc-core/integrity'
import type { Doc } from '#doc-core/model'
import { OrderKey } from '#doc-core/order-key'

const finite = z.number().finite()
const id = z.string().min(1)
const graphId = id.refine(
  (key) => key !== '__proto__' && key !== 'prototype' && key !== 'constructor',
  'Reserved graph ID',
)
const radius = finite.nonnegative()

const xy = z.strictObject({ x: finite, y: finite })
const matrix = z.strictObject({
  a: finite,
  b: finite,
  c: finite,
  d: finite,
  tx: finite,
  ty: finite,
})
const jsonValue: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    finite,
    z.string(),
    z.boolean(),
    z.null(),
    z.array(jsonValue),
    z.record(jsonValue),
  ]),
)

const fillBase = z.strictObject({ visible: z.boolean(), alpha: finite })
const fill = z.discriminatedUnion('type', [
  fillBase.extend({ type: z.literal('color'), color: z.string() }),
  fillBase.extend({
    type: z.literal('linear'),
    start: xy,
    end: xy,
    stops: z.array(
      z.strictObject({ offset: finite.min(0).max(1), color: z.string() }),
    ),
  }),
  fillBase.extend({
    type: z.literal('image'),
    url: z.string(),
    matrix: finite.array(),
  }),
])
const stroke = z.strictObject({
  visible: z.boolean(),
  width: finite,
  align: z.enum(['inner', 'center', 'outer']),
  fills: fill.array(),
  style: z.enum(['solid', 'dashed']),
  dash: finite,
  gap: finite,
  cap: z.enum(['butt', 'round', 'square']),
  join: z.enum(['bevel', 'round', 'miter']),
})
const strokeSide = z.union([
  z.strictObject({ type: z.enum(['all', 'top', 'bottom', 'left', 'right']) }),
  z.strictObject({
    type: z.literal('custom'),
    top: finite,
    bottom: finite,
    left: finite,
    right: finite,
  }),
])
const shadow = z.strictObject({
  visible: z.boolean(),
  offsetX: finite,
  offsetY: finite,
  blur: finite,
  spread: finite,
  fill,
})
const outline = z.strictObject({ width: finite, color: z.string() })
const style = z.strictObject({
  align: z.enum(['left', 'center', 'right']),
  fontFamily: z.union([z.string(), z.string().array()]),
  fontSize: finite,
  fontStyle: z.enum(['normal', 'italic', 'oblique']),
  fontWeight: z.union([z.enum(['normal', 'bold', 'bolder', 'lighter']), finite]),
  letterSpacing: finite,
  lineHeight: finite,
  decoration: outline.extend({ style: z.enum(['none', 'underline']) }).optional(),
})
const points = xy
  .extend({
    id,
    type: z.literal('point'),
    symmetric: z.enum(['angle', 'complete', 'none']),
    radius,
    in: xy.optional(),
    out: xy.optional(),
    isStart: z.boolean().optional(),
    isEnd: z.boolean().optional(),
  })
  .array()

const nodeBase = z.strictObject({
  id: graphId,
  name: z.string(),
  type: z.literal('node'),
  belong: z.strictObject({
    parentId: graphId,
    index: z.string().refine(OrderKey.isValid, 'Invalid order key'),
  }),
  lock: z.boolean(),
  visible: z.boolean(),
  width: finite,
  height: finite,
  matrix,
  aspectRatio: finite,
  opacity: finite,
  flip: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  fills: fill.array(),
  stroke,
  blurs: jsonValue.array(),
  shadows: shadow.array(),
  outline: outline.optional(),
})
const node = z.discriminatedUnion('variant', [
  nodeBase.extend({ variant: z.literal('frame'), radius, strokeSide }),
  nodeBase.extend({ variant: z.literal('group') }),
  nodeBase.extend({ variant: z.literal('rect'), radius, strokeSide }),
  nodeBase.extend({
    variant: z.literal('ellipse'),
    innerRate: finite,
    startAngle: finite,
    sweepAngle: finite,
  }),
  nodeBase.extend({ variant: z.literal('line'), points }),
  nodeBase.extend({
    variant: z.literal('path'),
    points,
    fillRule: z.enum(['nonzero', 'evenodd']).optional(),
  }),
  nodeBase.extend({ variant: z.literal('text'), content: z.string(), style }),
])
const page = z.strictObject({
  type: z.literal('page'),
  id: graphId,
  name: z.string(),
  background: z.string().optional(),
})

export const docSchema: z.ZodType<Doc> = z.strictObject({
  meta: z.strictObject({
    type: z.literal('design'),
    id,
    name: z.string(),
    version: finite.int().nonnegative(),
    pageIds: graphId.array(),
    userId: z.string(),
  }),
  graphs: z.record(graphId, z.union([node, page])),
})

export class DocJsonParser {
  static parse(input: unknown) {
    const parsed = docSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        stage: 'schema',
        issues: parsed.error.issues,
      } as const
    }

    const report = DocIntegrity.inspect(parsed.data)
    if (report.status !== 'healthy') {
      return {
        success: false,
        stage: 'integrity',
        issues: report.issues,
        report,
      } as const
    }

    return { success: true, doc: parsed.data } as const
  }
}
