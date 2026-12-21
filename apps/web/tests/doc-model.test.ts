import { DocGuards } from 'src/editor/doc/guards'
import { DocCreator } from 'src/editor/doc/creator'
import { YDocCodec } from 'src/editor/y-adapter/y-doc-codec'
import { XY } from '@gitborlando/geo'
import * as Y from 'yjs'
import { describe, expect, it, vi } from 'vitest'
import { GraphIndex } from 'src/editor/doc/graph-index'

vi.mock('src/view/i18n/config', () => ({ t: (key: string) => key }))
vi.stubGlobal('XY', XY)

describe('document model', () => {
  it('keeps pages and document JSON-safe without unused geometry fields', () => {
    vi.stubGlobal('autoBind', (instance: unknown) => instance)
    const docCreator = new DocCreator()
    const doc = docCreator.doc()
    const page = doc.graphs[doc.meta.pageIds[0]] as S.Page
    for (const node of [
      docCreator.frame(),
      docCreator.rect(),
      docCreator.line(),
      docCreator.path(),
      docCreator.text(),
    ])
      docCreator.addChild(doc, page, node)
    const roundTrip = JSON.parse(JSON.stringify(doc))

    expect(roundTrip).toEqual(doc)
    expect(roundTrip).not.toHaveProperty('points')
    for (const key of ['width', 'height', 'matrix', 'aspectRatio', 'belong'])
      expect(roundTrip.graphs[page.id]).not.toHaveProperty(key)
    const childIds = GraphIndex.fromGraphs(doc.graphs).childIds(page.id)
    expect(roundTrip.graphs).toMatchObject({
      [childIds[2]]: { points: expect.any(Array) },
      [childIds[3]]: { points: expect.any(Array) },
    })
    const yDoc = new Y.Doc()
    Y.applyUpdate(yDoc, YDocCodec.encode(doc))
    expect(YDocCodec.open(yDoc).state).toEqual(doc)
    yDoc.destroy()
  })

  it('recognizes only pages, frames, and groups as parents', () => {
    const parent = (type: string, variant?: string) => ({
      type,
      variant,
      childIds: [],
    })

    expect(DocGuards.isParent(parent('page'))).toBe(true)
    expect(DocGuards.isParent(parent('node', 'frame'))).toBe(true)
    expect(DocGuards.isParent(parent('node', 'group'))).toBe(true)
    for (const variant of ['rect', 'ellipse', 'line', 'path', 'text'])
      expect(DocGuards.isParent(parent('node', variant))).toBe(false)
    expect(DocGuards.isParent({ ...parent('node', 'rect'), childIds: [] })).toBe(
      false,
    )
    expect(DocGuards.isParent(null as never)).toBe(false)
    expect(DocGuards.isParent('page' as never)).toBe(false)
  })
})
