import { Service } from '@gitborlando/di-service'
import { Signal } from '@gitborlando/signal'
import { getSet, ThisAsAny } from '@gitborlando/utils'
import { YPlain, type YPlainChange, type YPlainPatch } from '@gitborlando/y-plain'
import { createAtom, runInAction, type IAtom } from 'mobx'
import { GRAPHS, Y_STATE_LOCAL_ORIGIN } from 'src/shared/constant'
import { IndexeddbPersistence } from 'y-indexeddb'
import * as Y from 'yjs'

export type YDocPatch = YPlainPatch

type YDocDownstream = (patches: YDocPatch[]) => void

@reflection
export class YDoc extends Service {
  yDoc!: Y.Doc
  plain!: YPlain<S.Doc>
  persistence!: IndexeddbPersistence

  flushPatch$ = Signal.create<YDocPatch>()
  beforeDestroy$ = Signal.create()
  settler$ = Signal.create<void>()

  private batchCallback?: () => unknown
  private batch: (fn: () => void) => void = (fn) => fn()

  private patches: YDocPatch[] = []
  private downstream = new Set<YDocDownstream>()

  private graphAtomMap = new Map<ID, IAtom>()
  private graphsAtom = createAtom('YDoc.graphs')

  constructor() {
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

  async setup(id: string, doc?: S.Doc) {
    this.patches = []
    this.yDoc = new Y.Doc()

    this.persistence = new IndexeddbPersistence(id, this.yDoc)
    await this.persistence.whenSynced

    this.plain = autoBind(new YPlain(this.yDoc.getMap<unknown>('doc'), doc))

    this.effect(() => {
      this.beforeDestroy$.dispatch()
      this.yDoc.destroy()
    })
    this.effect(this.plain.observe())
    this.effect(this.plain.subscribe(this.distribute))
  }

  transact(callback: () => void, origin = Y_STATE_LOCAL_ORIGIN) {
    this.runBatch(() => this.plain.transact(origin, callback))
  }

  bindBatch(batch: (fn: () => void) => void) {
    this.batch = batch
  }

  runBatch<T>(fn: () => T) {
    if (this.batchCallback) return fn()

    this.batchCallback = fn
    try {
      let result!: T
      this.batch(() => {
        try {
          result = fn()
        } finally {
          this.settler$.dispatch()
        }
      })
      return result
    } finally {
      this.batchCallback = undefined
    }
  }

  register(downstream: YDocDownstream) {
    this.downstream.add(downstream)
    return () => void this.downstream.delete(downstream)
  }

  onPatch(hook: (patches: YDocPatch) => void) {
    this.effect(this.flushPatch$.hook(hook))
  }

  getPatches() {
    const patches = [...this.patches]
    this.patches = []
    return patches
  }

  private distribute = ({ patches }: YPlainChange<S.Doc>) => {
    this.runBatch(() => {
      this.settler$.dispatch()
      if (!patches.length) return
      isDEV && (ThisAsAny.doc = this.doc)

      this.patches.push(...patches)
      this.downstream.forEach((handle) => handle(patches))
      patches.forEach((patch) => this.flushPatch$.dispatch(patch))

      runInAction(() => {
        for (const { keys, type } of patches) {
          const rootPath = keys[0]
          const nextPath = keys[1]
          if (rootPath !== GRAPHS || typeof nextPath !== 'string') continue

          const id = nextPath
          this.graphAtomMap.get(id)?.reportChanged()

          if (keys.length !== 2 || type === 'replace') continue

          if (type === 'remove') this.graphAtomMap.delete(id)
          this.graphsAtom.reportChanged()
        }
      })
    })
  }
}
