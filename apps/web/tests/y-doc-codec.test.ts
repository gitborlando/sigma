import type { YPlain } from '@gitborlando/y-plain'
import { YDocCodec } from 'src/editor/y-adapter/y-doc-codec'
import { DOC_MAP_KEY } from 'src/shared/constant'
import { afterEach, assert, describe, expect, it } from 'vitest'
import * as Y from 'yjs'

class DocFixture {
  static readonly geometry = {
    width: 320,
    height: 240,
    aspectRatio: -1,
    matrix: { a: 1, b: 0, c: 0, d: 1, tx: 24, ty: 48 },
  }

  static node(id: string): S.NodeLike {
    return {
      ...DocFixture.geometry,
      id,
      name: id,
      parentId: 'frame',
      type: 'node',
      lock: false,
      visible: true,
      opacity: 0.8,
      flip: 0,
      fills: [{ type: 'color', color: '#336699', alpha: 1, visible: true }],
      stroke: {
        visible: true,
        width: 2,
        align: 'center',
        fills: [{ type: 'color', color: '#112233', alpha: 0.5, visible: true }],
        style: 'dashed',
        dash: 4,
        gap: 2,
        cap: 'round',
        join: 'round',
      },
      blurs: [],
      shadows: [],
    }
  }

  static doc() {
    return {
      meta: {
        type: 'design',
        id: 'design',
        version: 0,
        name: '完整文档',
        pageIds: ['page'],
        userId: 'user',
      },
      graphs: {
        page: {
          type: 'page',
          id: 'page',
          name: '页面',
          childIds: ['frame'],
          background: '#ffffff',
        },
        frame: {
          ...DocFixture.node('frame'),
          variant: 'frame',
          parentId: 'page',
          childIds: ['rect', 'text', 'path'],
          radius: 12,
          strokeSide: { type: 'all' },
        },
        rect: {
          ...DocFixture.node('rect'),
          variant: 'rect',
          radius: 8,
          strokeSide: { type: 'all' },
        },
        text: {
          ...DocFixture.node('text'),
          variant: 'text',
          content: 'Hello 世界',
          style: {
            align: 'left',
            fontFamily: ['Arial', 'sans-serif'],
            fontSize: 16,
            fontStyle: 'normal',
            fontWeight: 500,
            letterSpacing: 1,
            lineHeight: 24,
          },
        },
        path: {
          ...DocFixture.node('path'),
          variant: 'path',
          fillRule: 'evenodd',
          points: [
            {
              id: 'point',
              type: 'point',
              symmetric: 'angle',
              x: 10,
              y: 20,
              radius: 3,
              in: { x: 5, y: 15 },
              out: { x: 15, y: 25 },
              isStart: true,
              isEnd: true,
            },
          ],
        },
      },
    } satisfies S.Doc
  }

  static expectContainers(plain: YPlain<S.Doc>) {
    expect(plain.getY(['meta'])).toBeInstanceOf(Y.Map)
    expect(plain.getY(['graphs'])).toBeInstanceOf(Y.Map)
    expect(plain.getY(['meta', 'pageIds'])).toBeInstanceOf(Y.Array)

    for (const graph of Object.values(plain.state.graphs)) {
      expect(plain.getY(['graphs', graph.id])).toBeInstanceOf(Y.Map)
      if ('childIds' in graph)
        expect(plain.getY(['graphs', graph.id, 'childIds'])).toBeInstanceOf(Y.Array)
      if (graph.type === 'page') {
        expect(graph).not.toHaveProperty('matrix')
        continue
      }

      DocFixture.expectPlainObject(plain.getY(['graphs', graph.id, 'matrix']))
      DocFixture.expectNodeContainers(plain, graph)
    }
  }

  private static expectNodeContainers(plain: YPlain<S.Doc>, node: S.Node) {
    DocFixture.expectPlainArray(plain.getY(['graphs', node.id, 'fills']))
    DocFixture.expectPlainObject(plain.getY(['graphs', node.id, 'stroke']))

    if (node.variant === 'path')
      DocFixture.expectPlainArray(plain.getY(['graphs', node.id, 'points']))
    if (node.variant === 'text')
      DocFixture.expectPlainObject(plain.getY(['graphs', node.id, 'style']))
  }

  private static expectPlainObject(container: unknown) {
    assert(container !== null && typeof container === 'object')
    expect(Object.getPrototypeOf(container)).toBe(Object.prototype)
    expect(Object.keys(container).length).toBeGreaterThan(0)
    expect(container).not.toBeInstanceOf(Y.AbstractType)
  }

  private static expectPlainArray(container: unknown) {
    assert(Array.isArray(container))
    expect(Object.getPrototypeOf(container)).toBe(Array.prototype)
    expect(container.length).toBeGreaterThan(0)
    expect(container).not.toBeInstanceOf(Y.AbstractType)
    DocFixture.expectPlainObject(container[0])
  }
}

describe('YDocCodec', () => {
  const documents = new Set<Y.Doc>()
  afterEach(() => {
    documents.forEach((document) => document.destroy())
    documents.clear()
  })

  it('uses identical containers for memory creation and encoded reopening', () => {
    const doc = DocFixture.doc()
    const created = YDocCodec.create(doc)
    const reopened = new Y.Doc()
    documents.add(created.yDoc).add(reopened)
    Y.applyUpdate(reopened, YDocCodec.encode(doc))

    DocFixture.expectContainers(created.plain)
    DocFixture.expectContainers(YDocCodec.open(reopened))
  })

  it('encodes added nodes with the same deep containers as initial nodes', () => {
    const doc = DocFixture.doc()
    const yDoc = new Y.Doc()
    documents.add(yDoc)
    Y.applyUpdate(yDoc, YDocCodec.encode(doc))
    const plain = YDocCodec.open(yDoc)
    for (const graph of Object.values(doc.graphs)) {
      expect(
        plain.set(['graphs', `${graph.id}-added`], {
          ...graph,
          id: `${graph.id}-added`,
        }),
      ).toBe(true)
    }

    DocFixture.expectContainers(plain)
    const reopened = new Y.Doc()
    documents.add(reopened)
    Y.applyUpdate(reopened, Y.encodeStateAsUpdate(yDoc))
    const reopenedPlain = YDocCodec.open(reopened)
    DocFixture.expectContainers(reopenedPlain)
    expect(reopenedPlain.state).toEqual(plain.state)
  })

  it.each([false, true])('preserves nonempty documents with seed=%s', (withSeed) => {
    const doc = DocFixture.doc()
    const { yDoc } = YDocCodec.create(doc)
    documents.add(yDoc)
    const before = Y.encodeStateAsUpdate(yDoc)
    const root = yDoc.getMap(DOC_MAP_KEY)
    const originalMeta = root.get('meta')
    const seed = DocFixture.doc()
    seed.meta.name = '不同的种子'
    seed.graphs.rect.radius = 99

    const plain = YDocCodec.open(yDoc, withSeed ? seed : undefined)

    expect(plain.state).toEqual(doc)
    expect(root.get('meta')).toBe(originalMeta)
    expect(Y.encodeStateAsUpdate(yDoc)).toEqual(before)
  })

  it('seeds an empty document and leaves it empty when no seed is supplied', () => {
    const yDoc = new Y.Doc()
    documents.add(yDoc)
    expect(YDocCodec.open(yDoc).state).toEqual({})
    expect(yDoc.getMap(DOC_MAP_KEY).size).toBe(0)

    const doc = DocFixture.doc()
    const plain = YDocCodec.open(yDoc, doc)
    expect(plain.state).toEqual(doc)
    DocFixture.expectContainers(plain)
  })

  it('round-trips the complete document without loss', () => {
    const doc = DocFixture.doc()
    const yDoc = new Y.Doc()
    documents.add(yDoc)
    const before = structuredClone(doc)
    Y.applyUpdate(yDoc, YDocCodec.encode(doc))

    expect(YDocCodec.open(yDoc).state).toEqual(before)
    expect(doc).toEqual(before)
  })
})
