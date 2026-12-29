import { Service, inject } from '@gitborlando/di-service'
import equal from 'fast-deep-equal'
import { computed, makeObservable } from 'mobx'
import type { PaintChannel } from 'src/editor/action/style'
import { DocIndex } from 'src/editor/doc/doc-index'
import {
  alignTypes,
  geometryFields,
  type GeometryInfo,
} from 'src/editor/doc/geometry-fields'
import { DocGuards } from 'src/editor/doc/guards'
import { DocHelper } from 'src/editor/doc/helper'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { MIXED_VALUE } from 'src/shared/constant'

export class SelectionProjection extends Service {
  readonly alignTypes = alignTypes

  constructor(
    private readonly select = inject(Select),
    private readonly yDoc = inject(YDoc),
    private readonly docHelper = inject(DocHelper),
    private readonly docIndex = inject(DocIndex),
  ) {
    super()
    makeObservable(this)
  }

  @computed get selectionKey() {
    return JSON.stringify(this.select.selectIds)
  }

  @computed get fills() {
    const fills = this.select.selectIds.map((id) =>
      this.yDoc.observedGraphField(id, 'fills'),
    )
    if (fills.every((nodeFills) => equal(nodeFills, fills[0]))) return fills[0]
  }

  @computed get stroke() {
    const strokes = this.select.selectIds.map((id) =>
      this.yDoc.observedGraphField(id, 'stroke'),
    )
    if (strokes.every((stroke) => equal(stroke, strokes[0]))) return strokes[0]
  }

  @computed get strokeSide() {
    const ids = this.select.selectIds
    if (ids.length !== 1) return

    return this.yDoc.observedGraphField<S.Rect | S.Frame, 'strokeSide'>(
      ids[0],
      'strokeSide',
    )
  }

  getFill(channel: PaintChannel, index: number) {
    return channel === 'fill' ? this.fills?.[index] : this.stroke?.fills[index]
  }

  getFillCount(channel: PaintChannel) {
    const paints = channel === 'fill' ? this.fills : this.stroke?.fills
    return paints?.length ?? 0
  }

  @computed get currentFields() {
    const nodes = this.select.observedSelectedNodes
    return geometryFields.filter((field) => nodes.some(field.supports))
  }

  @computed get currentGeometry() {
    const nodes = this.select.observedSelectedNodes
    const geometry: Partial<GeometryInfo> = {}

    for (const field of this.currentFields) {
      for (const node of nodes) {
        if (!field.supports(node)) continue
        const value = field.read(node, this.docHelper)
        if (geometry[field.key] !== undefined && geometry[field.key] !== value) {
          geometry[field.key] = MIXED_VALUE
          break
        }
        geometry[field.key] = value
      }
    }
    return geometry
  }

  @computed get canAlign() {
    const nodes = this.select.observedSelectedNodes
    if (nodes.length > 1) return true

    return (
      nodes.length === 1 &&
      DocGuards.isParent(nodes[0]) &&
      this.docIndex.observedChildCount(nodes[0].id) >= 2
    )
  }
}
