import { Service, inject } from '@gitborlando/di-service'
import autoBind from 'auto-bind'
import Color from 'color'
import { clamp } from 'es-toolkit'
import equal from 'fast-deep-equal'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocMutator } from 'src/editor/doc/mutator'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { COLOR, type IRGBA } from 'src/shared/color'
import { t } from 'src/shared/i18n'

export type PaintChannel = 'fill' | 'stroke'
export type StrokeEditableKey =
  | 'width'
  | 'align'
  | 'style'
  | 'dash'
  | 'gap'
  | 'cap'
  | 'join'

type ImageFillSnapshot = {
  readonly nodeIds: readonly ID[]
  readonly originalUrls: ReadonlyMap<ID, string>
  readonly channel: PaintChannel
  readonly index: number
}

type FillTransform = (fill: S.Fill) => S.Fill
type FillEditSession = {
  readonly nodeIds: readonly ID[]
  readonly channel: PaintChannel
  readonly index: number
  started: boolean
}

const strokeFieldLabels: Record<StrokeEditableKey, string> = {
  width: 'change stroke width',
  align: 'change stroke alignment',
  style: 'change stroke style',
  dash: 'change stroke dash',
  gap: 'change stroke gap',
  cap: 'change stroke cap',
  join: 'change stroke join',
}

export class StyleAction extends Service {
  constructor(
    private readonly select = inject(Select),
    private readonly yDoc = inject(YDoc),
    private readonly docCreator = inject(DocCreator),
    private readonly docMutator = inject(DocMutator),
    private readonly undo = inject(Undo),
  ) {
    super()
    autoBind(this)
  }

  addFill() {
    this.commitStyleStep(t('add fill'), () => {
      for (const node of this.select.getSelectedNodes()) {
        const fill = this.docCreator.fillColor(
          COLOR.gray,
          node.fills.length ? 0.25 : 1,
        )
        this.docMutator.setNodeFields(node.id, { fills: [...node.fills, fill] })
      }
    })
  }

  addStrokeFill() {
    this.commitStyleStep(t('add stroke fill'), () => {
      for (const node of this.select.getSelectedNodes()) {
        const stroke = node.stroke ?? this.docCreator.stroke()
        const fills = [...stroke.fills, this.docCreator.fillColor(COLOR.black)]
        this.docMutator.setNodeFields(node.id, {
          stroke: { ...stroke, visible: true, fills },
        })
      }
    })
  }

  deleteFill(channel: PaintChannel, index: number) {
    const label = channel === 'fill' ? t('delete fill') : t('delete stroke fill')
    this.commitStyleStep(label, () => {
      for (const node of this.select.getSelectedNodes()) {
        const paints = channel === 'fill' ? node.fills : node.stroke?.fills
        if (!paints?.[index]) continue

        const remaining = paints.filter((_, position) => position !== index)
        this.writePaints(node, channel, remaining)
      }
    })
  }

  setFillHex(channel: PaintChannel, index: number, hex: string) {
    const color = Color(`#${hex}`).toString()
    this.editSelectedFill(channel, index, (fill) =>
      fill.type === 'color' ? { ...fill, color } : fill,
    )
  }

  setFillAlpha(channel: PaintChannel, index: number, alpha: number) {
    this.editSelectedFill(channel, index, (fill) => ({
      ...fill,
      alpha: clamp(alpha, 0, 1),
    }))
  }

  toggleFillVisible(channel: PaintChannel, index: number) {
    this.editSelectedFill(channel, index, (fill) => ({
      ...fill,
      visible: !fill.visible,
    }))
  }

  changeFillType(
    channel: PaintChannel,
    index: number,
    type: S.Fill['type'],
    cachedFill?: S.Fill,
  ) {
    this.commitStyleStep(t('change fill type'), () => {
      const replacement = cachedFill ?? this.createDefaultFill(type)
      for (const node of this.select.getSelectedNodes()) {
        const paints = this.nextPaints(node, channel, index, () => replacement)
        if (paints) this.writePaints(node, channel, paints)
      }
    })
  }

  captureImageTarget(channel: PaintChannel, index: number): ImageFillSnapshot {
    const originalUrls = new Map<ID, string>()
    for (const node of this.select.getSelectedNodes()) {
      const fill = channel === 'fill' ? node.fills[index] : node.stroke?.fills[index]
      if (fill?.type === 'image') originalUrls.set(node.id, fill.url)
    }

    return { nodeIds: [...originalUrls.keys()], originalUrls, channel, index }
  }

  setFillImage(
    { nodeIds, originalUrls, channel, index }: ImageFillSnapshot,
    url: string,
  ) {
    this.commitStyleStep(t('change image fill'), () => {
      for (const id of nodeIds) {
        const node = this.yDoc.doc.graphs[id]
        if (node?.type !== 'node') continue

        const paints = this.nextPaints(node, channel, index, (fill) =>
          fill.type === 'image' && fill.url === originalUrls.get(id)
            ? { ...fill, url }
            : fill,
        )
        if (paints) this.writePaints(node, channel, paints)
      }
    })
  }

  startFillEdit(channel: PaintChannel, index: number) {
    const session: FillEditSession = {
      nodeIds: [...this.select.selectIds],
      channel,
      index,
      started: false,
    }

    return {
      setSolidColor: ({ r, g, b, a }: IRGBA) => {
        const color = Color.rgb(r, g, b).string()
        this.previewFillSession(session, (fill) =>
          fill.type === 'color' ? { ...fill, color, alpha: a } : fill,
        )
      },
      setGradientStopColor: (stopIndex: number, color: string) =>
        this.previewGradientStop(session, stopIndex, { color }),
      setGradientStopOffset: (stopIndex: number, offset: number) =>
        this.previewGradientStop(session, stopIndex, {
          offset: clamp(offset, 0, 1),
        }),
      commit: (label = t('adjust color')) => {
        if (session.started && this.undo.hasActiveGesture)
          this.undo.finishGesture(label)
        session.started = false
      },
    }
  }

  setStrokeField<K extends StrokeEditableKey>(field: K, value: S.Stroke[K]) {
    const normalized =
      typeof value === 'number' ? (clamp(value, 0, 1000) as S.Stroke[K]) : value

    this.commitStyleStep(t(strokeFieldLabels[field]), () => {
      for (const node of this.select.getSelectedNodes()) {
        const stroke = node.stroke ?? this.docCreator.stroke()
        this.docMutator.setNodeFields(node.id, {
          stroke: { ...stroke, [field]: normalized },
        })
      }
    })
  }

  setStrokeSide(type: Exclude<S.StrokeSide['type'], 'custom'>) {
    const nodes = this.select.getSelectedNodes()
    if (nodes.length !== 1 || !('strokeSide' in nodes[0])) return

    this.commitStyleStep(t('change stroke side'), () => {
      this.docMutator.setNodeFields<S.Rect | S.Frame>(nodes[0].id, {
        strokeSide: { type },
      })
    })
  }

  startStrokeSlide(field: 'width' | 'dash' | 'gap') {
    const origins = this.select
      .getSelectedNodes()
      .map(({ id, stroke }) => ({ id, start: stroke[field] }))
    let totalDelta = 0
    this.undo.beginGesture(t(strokeFieldLabels[field]), { type: 'state' })

    return {
      update: (delta: number) => {
        totalDelta += delta
        this.applyStrokeSlide(origins, field, totalDelta)
      },
      commit: () => this.undo.finishGesture(),
    }
  }

  private commitStyleStep(label: string, edit: () => void) {
    this.undo.runStep(label, () => this.docMutator.batch(edit), { type: 'state' })
  }

  private writePaints(node: S.Node, channel: PaintChannel, fills: S.Fill[]) {
    const patch =
      channel === 'fill' ? { fills } : { stroke: { ...node.stroke, fills } }
    this.docMutator.setNodeFields(node.id, patch)
  }

  private nextPaints(
    node: S.Node,
    channel: PaintChannel,
    index: number,
    change: FillTransform,
  ) {
    const paints = channel === 'fill' ? node.fills : node.stroke?.fills
    const current = paints?.[index]
    if (!current) return

    const replacement = change(current)
    if (!equal(current, replacement)) return paints.with(index, replacement)
  }

  private editSelectedFill(
    channel: PaintChannel,
    index: number,
    change: FillTransform,
  ) {
    const label = channel === 'fill' ? t('change fill') : t('change stroke')
    this.commitStyleStep(label, () => {
      for (const node of this.select.getSelectedNodes()) {
        const paints = this.nextPaints(node, channel, index, change)
        if (paints) this.writePaints(node, channel, paints)
      }
    })
  }

  private createDefaultFill(type: S.Fill['type']) {
    if (type === 'color') return this.docCreator.fillColor()
    if (type === 'linear') return this.docCreator.fillLinear()
    return this.docCreator.fillImage('')
  }

  private previewFillSession(session: FillEditSession, change: FillTransform) {
    this.docMutator.batch(() => {
      for (const id of session.nodeIds) {
        const node = this.yDoc.doc.graphs[id]
        if (node?.type !== 'node') continue

        const paints = this.nextPaints(node, session.channel, session.index, change)
        if (!paints) continue

        if (!session.started || !this.undo.hasActiveGesture) {
          this.undo.beginGesture(t('adjust color'), { type: 'state' })
          session.started = true
        }
        this.writePaints(node, session.channel, paints)
      }
    })
  }

  private previewGradientStop(
    session: FillEditSession,
    stopIndex: number,
    fields: Partial<S.FillLinear['stops'][number]>,
  ) {
    this.previewFillSession(session, (fill) => {
      if (fill.type !== 'linear' || !fill.stops[stopIndex]) return fill
      const stop = { ...fill.stops[stopIndex], ...fields }
      return { ...fill, stops: fill.stops.with(stopIndex, stop) }
    })
  }

  private applyStrokeSlide(
    origins: { id: ID; start: number }[],
    field: 'width' | 'dash' | 'gap',
    totalDelta: number,
  ) {
    this.docMutator.batch(() => {
      for (const { id, start } of origins) {
        const node = this.yDoc.doc.graphs[id]
        if (node?.type !== 'node') continue

        const stroke = {
          ...node.stroke,
          [field]: clamp(start + totalDelta, 0, 1000),
        }
        this.docMutator.setNodeFields(id, { stroke })
      }
    })
  }
}
