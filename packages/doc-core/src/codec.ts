import type * as S from '#doc-core/model'
import { YPlain, type YPlainOptions } from '@gitborlando/y-plain'
import { DOC_MAP_KEY, GRAPHS } from '#doc-core/constants'
import { DocIntegrity } from '#doc-core/integrity'
import * as Y from 'yjs'

export class YDocCodec {
  private static readonly options: YPlainOptions = {
    mutableContainers: [[GRAPHS]],
    shouldUseYType: (path) => path.length <= 2,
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

  static readMetaName(yDoc: Y.Doc): string | undefined {
    const meta = yDoc.getMap(DOC_MAP_KEY).get('meta')
    if (!(meta instanceof Y.Map)) return

    const name = meta.get('name')
    return typeof name === 'string' ? name : undefined
  }

  static inspectYDoc(yDoc: Y.Doc) {
    return DocIntegrity.inspect(this.open(yDoc).state)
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
