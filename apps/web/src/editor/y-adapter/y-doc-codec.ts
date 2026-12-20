import { YPlain, type YPlainOptions } from '@gitborlando/y-plain'
import { DOC_MAP_KEY, GRAPHS } from 'src/shared/constant'
import * as Y from 'yjs'

export class YDocCodec {
  private static readonly options: YPlainOptions = {
    mutableContainers: [[GRAPHS]],
    shouldUseYType: (path) =>
      path.length <= 2 ||
      (path.length === 3 && path[0] === GRAPHS && path[2] === 'childIds'),
  }

  static create(doc: S.Doc) {
    const yDoc = new Y.Doc()
    const plain = YDocCodec.open(yDoc, doc)
    return { yDoc, plain }
  }

  static open(yDoc: Y.Doc, seed?: S.Doc) {
    const root = yDoc.getMap<unknown>(DOC_MAP_KEY)
    if (root.size === 0 && seed) return new YPlain(root, seed, YDocCodec.options)

    return new YPlain<S.Doc>(root, undefined, YDocCodec.options)
  }

  static encode(doc: S.Doc) {
    const { yDoc } = YDocCodec.create(doc)
    try {
      return Y.encodeStateAsUpdate(yDoc)
    } finally {
      yDoc.destroy()
    }
  }
}
