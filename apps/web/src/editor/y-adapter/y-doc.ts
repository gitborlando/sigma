import { Service, inject } from '@gitborlando/di-service'
import { Signal } from '@gitborlando/signal'
import { getSet, ThisAsAny } from '@gitborlando/utils'
import type { YPlain, YPlainChange, YPlainPatch } from '@gitborlando/y-plain'
import { createAtom, runInAction, type IAtom } from 'mobx'
import { YDocCodec } from 'src/editor/y-adapter/y-doc-codec'
import { DocIndex } from 'src/editor/doc/doc-index'
import { GRAPHS, Y_STATE_LOCAL_ORIGIN } from 'src/shared/constant'
import { IndexeddbPersistence } from 'y-indexeddb'
import * as Y from 'yjs'

export type YDocPatch = YPlainPatch

type YDocDownstream = (patches: YDocPatch[]) => void

export class YDoc extends Service {
  yDoc!: Y.Doc
  plain!: YPlain<S.Doc>
  persistence?: IndexeddbPersistence

  flushPatch$ = Signal.create<YDocPatch>()
  beforeDestroy$ = Signal.create()
  settler$ = Signal.create<void>()

  private batchCallback?: () => unknown

  private downstream = new Set<YDocDownstream>()

  private graphAtomMap = new Map<ID, IAtom>()
  private graphsAtom = createAtom('YDoc.graphs')
  private graphsResetAtom = createAtom('YDoc.graphsReset')

  constructor(private readonly docIndex = inject(DocIndex)) {
    super()
    autoBind(this)
  }

  observedGraph(id: ID) {
    getSet(this.graphAtomMap, id, () => {
      const atom = createAtom(`YDoc.graphs.${id}`, undefined, () => {
        if (this.graphAtomMap.get(id) === atom) this.graphAtomMap.delete(id)
      })
      return atom
    }).reportObserved()
    return this.doc.graphs[id]
  }

  observedGraphs() {
    this.graphsAtom.reportObserved()
    return this.doc.graphs
  }

  observeGraphsReset() {
    this.graphsResetAtom.reportObserved()
  }

  get doc() {
    return this.plain.state
  }

  get insert() {
    return this.plain.insert
  }

  get set() {
    return this.plain.set
  }

  get replace() {
    return this.plain.replace
  }

  get delete() {
    return this.plain.delete
  }

  create(doc: S.Doc) {
    const { yDoc, plain } = YDocCodec.create(doc)
    this.bind(yDoc, plain)
  }

  async open(
    id: string,
    { persist = true, seed }: { persist?: boolean; seed?: S.Doc } = {},
  ) {
    const yDoc = new Y.Doc()

    if (persist) {
      this.persistence = new IndexeddbPersistence(id, yDoc)
      await this.persistence.whenSynced
    }

    this.bind(yDoc, YDocCodec.open(yDoc, seed))
  }

  private bind(yDoc: Y.Doc, plain: YPlain<S.Doc>) {
    this.yDoc = yDoc
    this.plain = autoBind(plain)
    this.docIndex.rebuild(this.doc.graphs ?? {})

    this.effect(() => {
      this.beforeDestroy$.dispatch()
      yDoc.destroy()
    })
    this.effect(this.plain.observe())
    this.effect(this.plain.subscribe(this.distribute))
  }

  transact(callback: () => void, origin: unknown = Y_STATE_LOCAL_ORIGIN) {
    this.runBatch(() => this.plain.transact(origin, callback))
  }

  runBatch<T>(fn: () => T) {
    if (this.batchCallback) return fn()

    this.batchCallback = fn
    try {
      return fn()
    } finally {
      try {
        this.settler$.dispatch()
      } finally {
        this.batchCallback = undefined
      }
    }
  }

  register(downstream: YDocDownstream) {
    this.downstream.add(downstream)
    return () => void this.downstream.delete(downstream)
  }

  onPatch(hook: (patches: YDocPatch) => void) {
    this.effect(this.flushPatch$.hook(hook))
  }

  private distribute = ({ patches }: YPlainChange<S.Doc>) => {
    this.runBatch(() => {
      this.settler$.dispatch()
      if (!patches.length) return
      this.docIndex.applyPatches(this.doc.graphs ?? {}, patches)
      isDEV && (ThisAsAny.doc = this.doc)

      this.downstream.forEach((handle) => handle(patches))
      patches.forEach((patch) => {
        // Whole-document restores rebuild the page through graphsResetAtom.
        if (patch.keys[0] === GRAPHS && patch.keys.length === 1) return
        this.flushPatch$.dispatch(patch)
      })

      runInAction(() => {
        for (const { keys, type } of patches) {
          const [root, id] = keys
          if (root !== GRAPHS) continue
          if (keys.length === 1) {
            this.graphAtomMap.forEach((atom) => atom.reportChanged())
            this.graphsAtom.reportChanged()
            this.graphsResetAtom.reportChanged()
            continue
          }
          if (typeof id !== 'string') continue
          this.graphAtomMap.get(id)?.reportChanged()

          if (keys.length !== 2 || type === 'replace') continue

          if (type === 'remove') this.graphAtomMap.delete(id)
          this.graphsAtom.reportChanged()
        }
      })
    })
  }
}
