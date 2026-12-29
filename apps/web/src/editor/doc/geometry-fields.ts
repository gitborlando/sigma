import { Angle } from '@gitborlando/geo'
import { clamp } from 'es-toolkit'
import type { DocHelper } from 'src/editor/doc/helper'
import type { DocMutator } from 'src/editor/doc/mutator'
import { MRect } from 'src/editor/geometry'
import { max } from 'src/editor/geometry/base'
import { MIXED_VALUE } from 'src/shared/constant'

export const alignTypes = <const>[
  'alignLeft',
  'alignCenter',
  'alignRight',
  'verticalTop',
  'verticalCenter',
  'verticalBottom',
]

export type AlignType = (typeof alignTypes)[number]

const obbKeys = ['x', 'y', 'width', 'height', 'rotation'] as const
export const geometryKeys = [
  ...obbKeys,
  'flip',
  'aspectRatio',
  'radius',
  'startAngle',
  'sweepAngle',
  'innerRate',
] as const

export type OBBKey = (typeof obbKeys)[number]
export type GeometryKey = (typeof geometryKeys)[number]
export type GeometryFieldValue = number | boolean
export type GeometryInfo = Record<
  GeometryKey,
  GeometryFieldValue | typeof MIXED_VALUE
>

type GeometryFieldBase<Value extends GeometryFieldValue> = {
  key: GeometryKey
  supports: (node: S.Node) => boolean
  read: (node: S.Node, docHelper: DocHelper) => Value
  apply: (node: S.Node, value: Value, docMutator: DocMutator) => void
}

export type NumberField = GeometryFieldBase<number> & { interaction: 'number' }
export type ToggleField = GeometryFieldBase<boolean> & { interaction: 'toggle' }
export type GeometryField = NumberField | ToggleField

const createMRectField = (key: OBBKey): NumberField => ({
  key,
  interaction: 'number',
  supports: () => true,
  read: (node, docHelper) => docHelper.getMRect(node)[key],
  apply: (node, value, docMutator) => {
    if (key === 'height' && node.variant === 'line') return

    const mrect = MRect.of(node)
    mrect[key] = value
    if (key === 'x' || key === 'y' || key === 'rotation') {
      docMutator.setMatrix(node, mrect.matrix)
      return
    }
    docMutator.setNodeSize(node, mrect.width, mrect.height)
  },
})

const aspectRatioField: ToggleField = {
  key: 'aspectRatio',
  interaction: 'toggle',
  supports: () => true,
  read: (node, docHelper) => docHelper.getMRect(node).aspectRatio > 0,
  apply: (node, value, docMutator) => {
    const mrect = MRect.of(node)
    mrect.lockAspectRatio(value)
    docMutator.setNodeFields(node.id, { aspectRatio: mrect.aspectRatio })
  },
}

const createNumberField = (
  key: Exclude<GeometryKey, OBBKey | 'aspectRatio'>,
  supports: (node: S.Node) => boolean,
  normalize = (value: number) => value,
): NumberField => ({
  key,
  interaction: 'number',
  supports,
  read: (node) => (node as S.Node & Record<typeof key, number>)[key],
  apply: (node, value, docMutator) => {
    docMutator.setNodeFields(node.id, { [key]: normalize(value) })
  },
})

const supportRadius = (node: S.Node) =>
  node.variant === 'frame' || node.variant === 'rect'
const supportEllipse = (node: S.Node) => node.variant === 'ellipse'

export const geometryFields: GeometryField[] = [
  aspectRatioField,
  ...obbKeys.map(createMRectField),
  createNumberField('flip', () => true),
  createNumberField('radius', supportRadius, (value) => max(0, value)),
  createNumberField('startAngle', supportEllipse, (value) => Angle.normal(value)),
  createNumberField('sweepAngle', supportEllipse, (value) => Angle.normal(value)),
  createNumberField('innerRate', supportEllipse, (value) => clamp(value, 0, 1)),
]

export const geometryFieldMap = new Map(
  geometryFields.map((field) => [field.key, field]),
)
