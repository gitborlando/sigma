import { expect, test } from 'vitest'
import * as Y from 'yjs'
import {
  createEmptyDoc,
  DOC_MAP_KEY,
  DocGuards,
  DocIntegrity,
  DocJsonParser,
  GRAPHS,
  GraphIndex,
  GraphTraverser,
  type Group,
  OrderKey,
  YDocCodec,
} from '@sigma/doc-core'

const group = (id: string, parentId: string, index = OrderKey.between()): Group => ({
  type: 'node',
  variant: 'group',
  id,
  name: id,
  belong: { parentId, index },
  lock: false,
  visible: true,
  width: 20,
  height: 10,
  aspectRatio: 2,
  matrix: { a: 1, b: 0, c: 0, d: 1, tx: 4, ty: 6 },
  fills: [],
  shadows: [],
  blurs: [],
  flip: 0,
  opacity: 1,
  stroke: {
    visible: false,
    width: 1,
    align: 'center',
    style: 'solid',
    fills: [],
    dash: 0,
    gap: 0,
    cap: 'butt',
    join: 'miter',
  },
})

test('empty documents have one page and independent IDs', () => {
  expect(createEmptyDoc().meta.id).not.toBe(createEmptyDoc().meta.id)
  const doc = createEmptyDoc({
    id: 'd',
    name: 'Draft',
    pageId: 'p',
    pageName: 'Start',
  })
  expect(doc.meta).toEqual({
    id: 'd',
    type: 'design',
    name: 'Draft',
    userId: '',
    pageIds: ['p'],
    version: 0,
  })
  expect(doc.graphs).toEqual({ p: { type: 'page', id: 'p', name: 'Start' } })
  expect(DocIntegrity.inspect(doc).status).toBe('healthy')
})

test('encoded updates preserve the Y.Map boundary and can be inspected directly', () => {
  const doc = createEmptyDoc({ name: 'Draft', pageId: 'p' })
  doc.graphs.g = group('g', 'p')
  const yDoc = new Y.Doc()
  try {
    expect(YDocCodec.readMetaName(yDoc)).toBeUndefined()
    expect(YDocCodec.inspectYDoc(yDoc).status).toBe('corrupted')
    Y.applyUpdate(yDoc, YDocCodec.encode(doc))
    expect(YDocCodec.readMetaName(yDoc)).toBe('Draft')
    expect(YDocCodec.inspectYDoc(yDoc).status).toBe('healthy')
    expect(YDocCodec.open(yDoc).state).toEqual(doc)
    const graphs = yDoc.getMap<Y.Map<Y.Map<unknown>>>(DOC_MAP_KEY).get(GRAPHS)
    expect(graphs?.get('g')).toBeInstanceOf(Y.Map)
    expect(graphs?.get('g')?.get('belong')).not.toBeInstanceOf(Y.Map)
  } finally {
    yDoc.destroy()
  }
})

test('graph traversal follows ordered siblings, not record insertion order', () => {
  const doc = createEmptyDoc({ pageId: 'p' })
  const [first, last] = OrderKey.manyBetween(null, null, 2)
  doc.graphs.b = group('b', 'p', last)
  doc.graphs.a = group('a', 'p', first)
  doc.graphs.c = group('c', 'a')
  expect(DocGuards.isPage(doc.graphs.p)).toBe(true)
  expect(DocGuards.isNode(doc.graphs.a, 'group')).toBe(true)
  expect(DocGuards.isParent(doc.graphs.a)).toBe(true)
  expect(GraphIndex.fromGraphs(doc.graphs).childIds('p')).toEqual(['a', 'b'])
  const visited: string[] = []
  new GraphTraverser({
    getDoc: () => doc,
    enter: ({ graph }) => {
      visited.push(graph.id)
    },
  }).traverse(doc.meta.pageIds)
  expect(visited).toEqual(['p', 'a', 'c', 'b'])
  expect(DocJsonParser.parse(doc)).toEqual({ success: true, doc })
})

test('import reports integrity issues separately from schema errors', () => {
  const doc = createEmptyDoc({ pageId: 'p' })
  doc.graphs.a = group('a', 'b')
  doc.graphs.b = group('b', 'a')
  expect(DocJsonParser.parse(doc)).toMatchObject({
    success: false,
    stage: 'integrity',
    issues: [{ code: 'parent-cycle' }],
  })
  for (const input of [
    null,
    {},
    { ...doc, graphs: [] },
    { ...doc, graphs: { p: { type: 'page' } } },
  ]) {
    expect(DocJsonParser.parse(input)).toMatchObject({
      success: false,
      stage: 'schema',
    })
  }
})

test.each([NaN, Infinity, -Infinity])(
  'import rejects non-finite coordinates: %s',
  (coordinate) => {
    const doc = createEmptyDoc({ pageId: 'p' })
    doc.graphs.g = group('g', 'p')
    doc.graphs.g.matrix.tx = coordinate
    expect(DocJsonParser.parse(doc)).toMatchObject({
      success: false,
      stage: 'schema',
    })
  },
)
