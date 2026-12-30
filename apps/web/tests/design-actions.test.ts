import { getServicesProxy, ServiceContainer } from '@gitborlando/di-service'
import Color from 'color'
import { autorun } from 'mobx'
import { GeometryAction } from 'src/editor/action/geometry'
import { StyleAction } from 'src/editor/action/style'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { Matrix } from 'src/editor/geometry'
import { LayerNodeTree } from 'src/editor/projection/layer-tree'
import { SelectionProjection } from 'src/editor/projection/selection'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { COLOR } from 'src/shared/color'
import { MIXED_VALUE } from 'src/shared/constant'
import { assert, describe, expect, it, onTestFinished, vi } from 'vitest'

vi.mock('src/shared/i18n', () => ({ t: (key: string) => key }))

const setup = () => {
  const container = new ServiceContainer({
    yDoc: YDoc,
    index: DocIndex,
    creator: DocCreator,
    finder: DocFinder,
    helper: DocHelper,
    mutator: DocMutator,
    select: Select,
    undo: Undo,
    selectionProjection: SelectionProjection,
    layers: LayerNodeTree,
    styleAction: StyleAction,
    geometryAction: GeometryAction,
  })
  onTestFinished(() => container.dispose())
  const editor = getServicesProxy(container)
  const { creator, finder, yDoc, select, undo } = editor
  const doc = creator.doc()
  const page = doc.graphs[doc.meta.pageIds[0]]
  assert(page.type === 'page')
  const first = creator.rect({
    width: 40,
    fills: [creator.fillColor(COLOR.blue), creator.fillImage('fill-a')],
    stroke: creator.stroke({
      width: 3,
      fills: [creator.fillColor(COLOR.black), creator.fillImage('stroke-a')],
    }),
  })
  const second = creator.rect({
    width: 60,
    matrix: Matrix.identity().translate(120, 80).plain(),
    fills: [creator.fillColor(COLOR.white), creator.fillImage('fill-b')],
    stroke: creator.stroke({
      width: 7,
      fills: [creator.fillColor(COLOR.gray), creator.fillImage('stroke-b')],
    }),
  })
  creator.addChild(doc, page, first)
  creator.addChild(doc, page, second)
  yDoc.create(doc)
  select.selectPage(page.id)
  select.select(first.id)
  undo.setup()
  const node = (id = first.id) => finder.findNode(id)
  return { editor, first, second, node }
}

it('updates SelectionProjection.canAlign when the selected frame gains a second child', () => {
  const { editor } = setup()
  const { creator, mutator, select, selectionProjection } = editor
  const frame = creator.frame()
  mutator.insertNodes(select.selectPageId, [frame])
  select.replaceSelection({ [frame.id]: true })
  const alignment = vi.fn()
  onTestFinished(autorun(() => alignment(selectionProjection.canAlign)))
  expect(alignment).toHaveBeenLastCalledWith(false)

  mutator.insertNodes(frame.id, [creator.rect()])
  expect(selectionProjection.canAlign).toBe(false)
  mutator.insertNodes(frame.id, [creator.rect()])
  expect(alignment).toHaveBeenLastCalledWith(true)
})

it('scopes LayerNodeTree.hasNodeExpanded and bulk toggles to the current page', () => {
  const { editor } = setup()
  const { creator, layers, mutator, select } = editor
  const pageA = select.selectPageId
  const pageB = creator.page()
  const frameA = creator.frame()
  const frameB = creator.frame()
  mutator.insertNodes(pageA, [frameA])
  mutator.addPage(pageB)
  mutator.insertNodes(pageB.id, [frameB])
  layers.toggleNodeExpanded(frameA.id, true)
  expect(layers.hasNodeExpanded).toBe(true)

  select.selectPage(pageB.id)
  expect(layers.hasNodeExpanded).toBe(false)
  layers.toggleAllNodeExpanded(true)
  expect(layers.getNodeExpanded(frameB.id)).toBe(true)
  expect(layers.hasNodeExpanded).toBe(true)
  layers.toggleAllNodeExpanded(false)
  expect(layers.hasNodeExpanded).toBe(false)
  select.selectPage(pageA)
  expect(layers.getNodeExpanded(frameA.id)).toBe(true)
  expect(layers.hasNodeExpanded).toBe(true)
})

describe('StyleAction', () => {
  it('appends to each selected node without replacing mixed fills or strokes', () => {
    const { editor, first, second, node } = setup()
    const { styleAction, select, undo } = editor
    select.select(second.id)
    styleAction.addFill()
    styleAction.addStrokeFill()

    for (const original of [first, second]) {
      expect(node(original.id).fills).toEqual([...original.fills, expect.anything()])
      expect(node(original.id).stroke).toEqual({
        ...original.stroke,
        fills: [...original.stroke.fills, expect.anything()],
      })
    }
    undo.undo()
    for (const original of [first, second]) {
      expect(node(original.id).stroke).toEqual(original.stroke)
      expect(node(original.id).fills).toHaveLength(3)
    }
    undo.undo()
    for (const original of [first, second]) {
      expect(node(original.id).fills).toEqual(original.fills)
    }
  })

  describe.each(['fill', 'stroke'] as const)('%s', (channel) => {
    const paints = (node: S.Node) =>
      channel === 'fill' ? node.fills : node.stroke.fills

    it('undoes hex, alpha and visibility independently', () => {
      const { editor, first, node } = setup()
      const { styleAction, undo } = editor
      const solid = () => paints(node())[0]
      styleAction.setFillHex(channel, 0, '123456')
      const changed = solid()
      assert(changed.type === 'color')
      expect(Color(changed.color).hex()).toBe('#123456')
      styleAction.setFillAlpha(channel, 0, 0.4)
      styleAction.toggleFillVisible(channel, 0)
      expect(solid()).toMatchObject({ alpha: 0.4, visible: false })
      expect(undo.stack).toHaveLength(3)

      undo.undo()
      expect(solid()).toMatchObject({ alpha: 0.4, visible: true })
      undo.undo()
      expect(solid()).toEqual(changed)
      undo.undo()
      expect(paints(node())).toEqual(paints(first))
    })

    it('replaces only the captured image even after selection changes', () => {
      const { editor, first, second, node } = setup()
      const { styleAction, select, undo } = editor
      const snapshot = styleAction.captureImageTarget(channel, 1)
      assert(snapshot)
      select.replaceSelection({ [second.id]: true })
      styleAction.setFillImage(snapshot, 'uploaded')

      expect(paints(node())).toEqual([
        paints(first)[0],
        { ...paints(first)[1], url: 'uploaded' },
      ])
      expect(node(second.id)).toEqual(second)
      undo.undo()
      expect(node()).toEqual(first)
    })

    it('ignores a late upload when another image replaced the original', () => {
      const { editor, node } = setup()
      const { styleAction, undo } = editor
      const snapshot = styleAction.captureImageTarget(channel, 1)
      assert(snapshot)
      const newer = styleAction.captureImageTarget(channel, 1)
      assert(newer)
      styleAction.setFillImage(newer, 'newer')
      styleAction.setFillImage(snapshot, 'stale')
      expect(paints(node())[1]).toMatchObject({ url: 'newer' })
      expect(undo.stack).toHaveLength(1)
    })

    it('ignores a late upload after remote deletion', () => {
      const { editor, first, second, node } = setup()
      const { styleAction, yDoc, undo } = editor
      const snapshot = styleAction.captureImageTarget(channel, 1)
      assert(snapshot)
      yDoc.transact(() => yDoc.delete(['graphs', first.id]), 'remote')
      styleAction.setFillImage(snapshot, 'stale')
      expect(yDoc.doc.graphs[first.id]).toBeUndefined()
      expect(node(second.id)).toEqual(second)
      expect(undo.stack).toHaveLength(0)
    })

    it('groups previews on the original selection into one undo step', () => {
      const { editor, first, second, node } = setup()
      const { styleAction, select, undo } = editor
      const edit = styleAction.startFillEdit(channel, 0)
      expect(undo.hasActiveGesture).toBe(false)
      select.replaceSelection({ [second.id]: true })
      edit.setSolidColor({ r: 10, g: 20, b: 30, a: 0.5 })
      expect(paints(node())[0].alpha).toBe(0.5)
      edit.setSolidColor({ r: 255, g: 0, b: 0, a: 0.8 })
      expect(undo.stack).toHaveLength(0)
      edit.commit()
      const preview = paints(node())[0]
      assert(preview.type === 'color')
      expect(Color(preview.color).hex()).toBe('#FF0000')
      expect(preview.alpha).toBe(0.8)
      expect(node(second.id)).toEqual(second)
      expect(undo.stack).toHaveLength(1)
      undo.undo()
      expect(node()).toEqual(first)
      select.replaceSelection({ [first.id]: true })
      undo.redo()
      expect(select.selectIds).toEqual([second.id])
      expect(paints(node())[0]).toEqual(preview)
    })

    it('edits gradient stops together and restores a cached fill at the same index', () => {
      const { editor, first, node } = setup()
      const { styleAction, undo } = editor
      const cached = paints(first)[1]
      styleAction.changeFillType(channel, 1, 'linear')
      const gradient = paints(node())[1]
      assert(gradient.type === 'linear')
      const edit = styleAction.startFillEdit(channel, 1)
      edit.setGradientStopColor(1, COLOR.black)
      edit.setGradientStopOffset(1, 0.6)
      edit.commit('Edit gradient')
      expect(undo.stack).toHaveLength(2)
      expect(undo.stack[1].description).toBe('Edit gradient')
      const edited = paints(node())[1]
      expect(edited).toMatchObject({
        stops: [gradient.stops[0], { color: COLOR.black, offset: 0.6 }],
      })

      styleAction.changeFillType(channel, 1, cached.type, cached)
      expect(node()).toEqual(first)
      undo.undo()
      expect(paints(node())[1]).toEqual(edited)
      undo.undo()
      expect(paints(node())[1]).toEqual(gradient)
      undo.undo()
      expect(node()).toEqual(first)
    })

    it('skips remotely deleted nodes during a live edit', () => {
      const { editor, first, second, node } = setup()
      const { select, styleAction, yDoc, undo } = editor
      select.select(second.id)
      const edit = styleAction.startFillEdit(channel, 0)
      edit.setSolidColor({ r: 10, g: 20, b: 30, a: 0.5 })
      yDoc.transact(() => yDoc.delete(['graphs', first.id]), 'remote')
      edit.setSolidColor({ r: 255, g: 0, b: 0, a: 0.8 })
      edit.commit()
      expect(yDoc.doc.graphs[first.id]).toBeUndefined()
      expect(paints(node(second.id))[0].alpha).toBe(0.8)
      expect(undo.stack).toHaveLength(1)
    })
  })

  it('starts a new picker gesture after undo interrupts a preview', () => {
    const { editor, first, node } = setup()
    const { styleAction, undo } = editor
    const edit = styleAction.startFillEdit('fill', 0)
    edit.setSolidColor({ r: 10, g: 20, b: 30, a: 0.5 })
    undo.undo()
    expect(node()).toEqual(first)

    edit.setSolidColor({ r: 255, g: 0, b: 0, a: 0.8 })
    edit.commit()
    expect(node().fills[0].alpha).toBe(0.8)
    expect(undo.canRedo).toBe(false)
    undo.undo()
    expect(node()).toEqual(first)
  })

  it.each(['width', 'dash', 'gap'] as const)('groups stroke %s updates', (key) => {
    const { editor, first, node } = setup()
    const { styleAction, undo } = editor
    const slide = styleAction.startStrokeSlide(key)
    assert(slide)
    slide.update(2)
    expect(node().stroke[key]).toBe(first.stroke[key] + 2)
    slide.update(3)
    expect(undo.stack).toHaveLength(0)
    slide.commit()
    expect(node().stroke[key]).toBe(first.stroke[key] + 5)
    expect(undo.stack).toHaveLength(1)
    undo.undo()
    expect(node().stroke).toEqual(first.stroke)
  })
})

describe('GeometryAction', () => {
  it('writes discrete fields without mutating previously cached geometry', () => {
    const { editor, first, node } = setup()
    const { geometryAction, helper, undo } = editor
    const original = helper.getMRect(node())
    geometryAction.setGeometry('x', 30)
    expect(original.x).toBe(0)
    const moved = helper.getMRect(node())
    expect(moved.x).toBe(30)
    geometryAction.setGeometry('width', 70)
    expect(moved.width).toBe(40)
    expect(node().width).toBe(70)
    undo.undo()
    expect(node().width).toBe(40)
    expect(node().matrix.tx).toBe(30)
    undo.undo()
    expect(node()).toEqual(first)
  })

  it('commits mixed widths as one relative slide before the next edit', () => {
    const { editor, second, node } = setup()
    const { select, selectionProjection, geometryAction, undo } = editor
    select.select(second.id)
    expect(selectionProjection.currentGeometry.width).toBe(MIXED_VALUE)
    const widths = () => [node().width, node(second.id).width]
    const slide = geometryAction.startSlideGeometry('width')
    assert(slide)
    slide.update(4)
    expect(widths()).toEqual([44, 64])
    slide.update(-1)
    expect(undo.stack).toHaveLength(0)
    slide.commit()
    expect(undo.stack).toHaveLength(1)
    expect(widths()).toEqual([43, 63])
    geometryAction.setGeometry('width', 90)
    expect(widths()).toEqual([90, 90])
    undo.undo()
    expect(widths()).toEqual([43, 63])
    undo.undo()
    expect(widths()).toEqual([40, 60])
  })

  it('continues sliding remaining nodes after a remote deletion', () => {
    const { editor, first, second, node } = setup()
    const { select, geometryAction, yDoc } = editor
    select.select(second.id)
    const slide = geometryAction.startSlideGeometry('width')
    assert(slide)
    slide.update(4)
    yDoc.transact(() => yDoc.delete(['graphs', first.id]), 'remote')
    slide.update(3)
    slide.commit()

    expect(yDoc.doc.graphs[first.id]).toBeUndefined()
    expect(node(second.id).width).toBe(second.width + 7)
  })

  it.each(['x', 'y'] as const)('flips a single node on %s', (axis) => {
    const { editor, first, node } = setup()
    editor.geometryAction.flipSelected(axis)
    expect(node().flip).toBe(axis === 'x' ? 1 : 2)
    expect(node().matrix).toEqual(first.matrix)
    editor.undo.undo()
    expect(node()).toEqual(first)
  })

  it.each(['x', 'y'] as const)(
    'mirrors the selection around its %s center',
    (axis) => {
      const { editor, first, second, node } = setup()
      const { select, geometryAction, helper, undo } = editor
      select.select(second.id)
      geometryAction.flipSelected(axis)
      const left = helper.getWorldRenderMatrix(node())
      const right = helper.getWorldRenderMatrix(node(second.id))
      if (axis === 'x') {
        expect(left).toMatchObject({ a: -1, tx: 180, ty: 0 })
        expect(right).toMatchObject({ a: -1, tx: 60, ty: 80 })
      } else {
        expect(left).toMatchObject({ d: -1, tx: 0, ty: 180 })
        expect(right).toMatchObject({ d: -1, tx: 120, ty: 100 })
      }
      expect(undo.stack).toHaveLength(1)
      undo.undo()
      expect(node()).toEqual(first)
      expect(node(second.id)).toEqual(second)
    },
  )

  it('rotates each selected node by 90 degrees and preserves cached rectangles', () => {
    const { editor, first, second, node } = setup()
    const { select, geometryAction, helper, undo } = editor
    select.select(second.id)
    const before = helper.getMRect(node())
    geometryAction.rotateSelected90()
    expect(before.rotation).toBe(0)
    expect(helper.getMRect(node()).rotation).toBeCloseTo(90)
    expect(helper.getMRect(node(second.id)).rotation).toBeCloseTo(90)
    undo.undo()
    expect(node()).toEqual(first)
    expect(node(second.id)).toEqual(second)
  })

  it('aligns the selection to its left edge in one step', () => {
    const { editor, first, second, node } = setup()
    editor.select.select(second.id)
    editor.geometryAction.alignSelected('alignLeft')
    expect(node()).toEqual(first)
    expect(node(second.id).matrix).toMatchObject({ tx: 0, ty: 80 })
    editor.undo.undo()
    expect(node(second.id)).toEqual(second)
  })
})

it('rejects style and geometry writes on a read-only document', () => {
  const { editor, first, node } = setup()
  const { yDoc, styleAction, geometryAction, undo } = editor
  vi.spyOn(yDoc, 'readOnly', 'get').mockReturnValue(true)
  const updates = vi.fn()
  yDoc.yDoc.on('update', updates)
  const writes = [
    () => styleAction.addFill(),
    () => styleAction.addStrokeFill(),
    () => styleAction.setFillAlpha('fill', 0, 0.3),
    () => geometryAction.setGeometry('width', 99),
    () => geometryAction.flipSelected('x'),
  ]
  for (const write of writes) expect(write).toThrow(/read-only/)
  expect(node()).toEqual(first)
  expect(updates).not.toHaveBeenCalled()
  expect(undo.stack).toHaveLength(0)
})
