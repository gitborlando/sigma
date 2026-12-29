import { Service, inject } from '@gitborlando/di-service'
import { AABB, XY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { Undo } from 'src/editor/action/undo'
import {
  geometryFieldMap,
  type AlignType,
  type GeometryFieldValue,
  type GeometryKey,
  type NumberField,
} from 'src/editor/doc/geometry-fields'
import { DocGuards } from 'src/editor/doc/guards'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { Matrix, MRect } from 'src/editor/geometry'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { t } from 'src/shared/i18n'

type SlideOrigin = { id: ID; value: number }

export class GeometryAction extends Service {
  constructor(
    private readonly select = inject(Select),
    private readonly docHelper = inject(DocHelper),
    private readonly docMutator = inject(DocMutator),
    private readonly undo = inject(Undo),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(this)
  }

  setGeometry(key: GeometryKey, value: GeometryFieldValue) {
    const field = geometryFieldMap.get(key)
    if (!field) return
    const nodes = this.select.getSelectedNodes().filter(field.supports)
    if (!nodes.length) return

    this.undo.runStep(
      `${t('modify geometry property')}: ${key}`,
      () =>
        this.docMutator.batch(() => {
          for (const node of nodes) {
            if (field.interaction === 'number' && typeof value === 'number')
              field.apply(node, value, this.docMutator)
            else if (field.interaction === 'toggle' && typeof value === 'boolean')
              field.apply(node, value, this.docMutator)
          }
        }),
      { type: 'state' },
    )
  }

  startSlideGeometry(key: GeometryKey) {
    const field = geometryFieldMap.get(key)
    if (field?.interaction !== 'number') return

    const origins: SlideOrigin[] = this.select
      .getSelectedNodes()
      .filter(field.supports)
      .map((node) => ({ id: node.id, value: field.read(node, this.docHelper) }))
    if (!origins.length) return

    let totalDelta = 0
    this.undo.beginGesture(`${t('modify geometry property')}: ${key}`, {
      type: 'state',
    })

    return {
      update: (delta: number) => {
        totalDelta += delta
        this.applySlideField(field, origins, totalDelta)
      },
      commit: () => this.undo.finishGesture(),
    }
  }

  flipSelected(axis: 'x' | 'y') {
    const nodes = this.select.getSelectedNodes()
    if (!nodes.length) return

    if (nodes.length === 1) {
      this.setGeometry('flip', nodes[0].flip ^ (axis === 'x' ? 1 : 2))
      return
    }
    this.mirrorNodes(nodes, axis)
  }

  rotateSelected90() {
    const nodes = this.select.getSelectedNodes()
    if (!nodes.length) return

    this.undo.runStep(
      `${t('modify geometry property')}: rotation`,
      () =>
        this.docMutator.batch(() => {
          for (const node of nodes) {
            const rect = MRect.of(node)
            rect.rotation += 90
            this.docMutator.setMatrix(node, rect.matrix)
          }
        }),
      { type: 'state' },
    )
  }

  alignSelected(align: AlignType) {
    const selected = this.select.getSelectedNodes()
    const nodes =
      selected.length === 1 && DocGuards.isParent(selected[0])
        ? this.docHelper.getChildren(selected[0])
        : selected
    if (nodes.length < 2) return

    const boundsList = nodes.map(this.sceneBounds)
    const selectionBounds = AABB.merge(boundsList)

    this.undo.runStep(
      t('set alignment'),
      () =>
        this.docMutator.batch(() => {
          nodes.forEach((node, index) => {
            const shift = this.alignShift(align, selectionBounds, boundsList[index])
            if (shift.x === 0 && shift.y === 0) return

            const localShift = this.docHelper
              .getAncestorMatrix(node)
              .applyShift(shift, true)
            this.docMutator.setMatrix(
              node,
              Matrix.of(node.matrix).shift(localShift).plain(),
            )
          })
        }),
      { type: 'state' },
    )
  }

  private applySlideField(
    field: NumberField,
    origins: SlideOrigin[],
    totalDelta: number,
  ) {
    this.docMutator.batch(() => {
      for (const { id, value } of origins) {
        const node = this.yDoc.doc.graphs[id]
        if (node?.type !== 'node' || !field.supports(node)) continue
        field.apply(node, value + totalDelta, this.docMutator)
      }
    })
  }

  private mirrorNodes(nodes: S.Node[], axis: 'x' | 'y') {
    const { centerX, centerY } = AABB.rect(AABB.merge(nodes.map(this.sceneBounds)))
    const reflection = Matrix.identity().set(
      axis === 'x' ? { a: -1, tx: centerX * 2 } : { d: -1, ty: centerY * 2 },
    )

    this.undo.runStep(
      `${t('modify geometry property')}: flip`,
      () =>
        this.docMutator.batch(() => {
          for (const node of nodes) {
            const ancestor = this.docHelper.getAncestorMatrix(node)
            const local = ancestor.invert().append(reflection).append(ancestor)
            this.docMutator.setMatrix(
              node,
              Matrix.of(node.matrix).prepend(local).plain(),
            )
          }
        }),
      { type: 'state' },
    )
  }

  private sceneBounds(node: S.Node) {
    return MRect.fromRect(node, this.docHelper.getRootMatrix(node)).aabb
  }

  private alignShift(align: AlignType, selectionBounds: AABB, nodeBounds: AABB) {
    switch (align) {
      case 'alignLeft':
        return XY.$(selectionBounds.minX - nodeBounds.minX, 0)
      case 'alignCenter':
        return XY.$(
          AABB.rect(selectionBounds).centerX - AABB.rect(nodeBounds).centerX,
          0,
        )
      case 'alignRight':
        return XY.$(selectionBounds.maxX - nodeBounds.maxX, 0)
      case 'verticalTop':
        return XY.$(0, selectionBounds.minY - nodeBounds.minY)
      case 'verticalCenter':
        return XY.$(
          0,
          AABB.rect(selectionBounds).centerY - AABB.rect(nodeBounds).centerY,
        )
      case 'verticalBottom':
        return XY.$(0, selectionBounds.maxY - nodeBounds.maxY)
    }
  }
}
