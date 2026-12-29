import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { Signal } from '@gitborlando/signal'
import type { YPlain, YPlainChange, YPlainPatch } from '@gitborlando/y-plain'
import { createAtom, runInAction, type IAtom } from 'mobx'
import { YDocCodec } from 'src/editor/y-adapter/y-doc-codec'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocIntegrity, type DocIntegrityReport } from 'src/editor/doc/integrity'
import { GRAPHS, Y_STATE_LOCAL_ORIGIN } from 'src/shared/constant'
import { IndexeddbPersistence } from 'y-indexeddb'
import * as Y from 'yjs'

export type YDocPatch = YPlainPatch

type YDocDownstream = (patches: YDocPatch[]) => void

export class YDoc extends Service {
  yDoc!: Y.Doc
  plain!: YPlain<S.Doc>
  persistence?: IndexeddbPersistence
  integrityReport?: DocIntegrityReport

  flushPatch$ = Signal.create<YDocPatch>()
  beforeDestroy$ = Signal.create()
  settler$ = Signal.create<void>()

  private batchCallback?: () => unknown

  private downstream = new Set<YDocDownstream>()

  private metaFieldAtomMap = new Map<keyof S.Meta, IAtom>()
  private graphAtomMap = new Map<ID, IAtom>()
  private graphFieldAtomMap = new Map<ID, Map<string, IAtom>>()
  private graphsAtom = createAtom('YDoc.graphs')
  private graphsResetAtom = createAtom('YDoc.graphsReset')

  constructor(private readonly docIndex = inject(DocIndex)) {
    super()
    autoBind(this)
  }

  private observeKey<Key extends string>(
    atoms: Map<Key, IAtom>,
    key: Key,
    name: string,
    onEmpty?: () => void,
  ) {
    const existing = atoms.get(key)
    if (existing) return existing.reportObserved()

    const atom = createAtom(name, undefined, () => {
      if (atoms.get(key) !== atom) return
      atoms.delete(key)
      if (!atoms.size) onEmpty?.()
    })
    if (!atom.reportObserved()) return false
    atoms.set(key, atom)
    return true
  }

  observedMeta<Key extends keyof S.Meta>(key: Key): S.Meta[Key] {
    this.observeKey(this.metaFieldAtomMap, key, `YDoc.meta.${key}`)
    return this.doc.meta[key]
  }

  observedGraph(id: ID) {
    this.observeKey(this.graphAtomMap, id, `YDoc.graphs.${id}`)
    return this.doc.graphs[id]
  }

  observedGraphField<T extends S.Graph = S.Node, Key extends keyof T = keyof T>(
    id: ID,
    field: Key,
  ): T[Key] | undefined {
    const existing = this.graphFieldAtomMap.get(id)
    const fields = existing ?? new Map<string, IAtom>()
    const key = String(field)
    const observed = this.observeKey(fields, key, `YDoc.graphs.${id}.${key}`, () => {
      if (this.graphFieldAtomMap.get(id) === fields)
        this.graphFieldAtomMap.delete(id)
    })
    if (!existing && observed) this.graphFieldAtomMap.set(id, fields)

    return (this.doc.graphs[id] as T | undefined)?.[field]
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

  get readOnly() {
    return this.integrityReport?.status === 'corrupted'
  }

  get saveBlocked() {
    return this.readOnly
  }

  checkIntegrity() {
    let report = DocIntegrity.inspect(this.doc)
    if (report.status === 'repairable') {
      const { repairedPageIds } = report
      this.transact(() => this.set(['meta', 'pageIds'], repairedPageIds))
      report = DocIntegrity.inspect(this.doc)
    }

    this.integrityReport = report
    return report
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
    this.integrityReport = undefined
    this.yDoc = yDoc
    this.plain = autoBind(plain)
    this.docIndex.rebuild(this.doc.graphs ?? {})

    this.effect(() => {
      this.beforeDestroy$.dispatch()
      this.graphAtomMap.clear()
      this.graphFieldAtomMap.clear()
      this.metaFieldAtomMap.clear()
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

      this.downstream.forEach((handle) => handle(patches))
      patches.forEach((patch) => {
        if (patch.keys[0] === GRAPHS && patch.keys.length === 1) return
        this.flushPatch$.dispatch(patch)
      })

      const changed = new Set<IAtom>()
      for (const patch of patches) this.collectChangedAtoms(patch, changed)
      runInAction(() => changed.forEach((atom) => atom.reportChanged()))
    })
  }

  private collectChangedAtoms({ keys, type }: YDocPatch, changed: Set<IAtom>) {
    const [root, id, field] = keys
    const add = (atom?: IAtom) => {
      if (atom) changed.add(atom)
    }
    if (root === 'meta') {
      if (keys.length === 1) this.metaFieldAtomMap.forEach(add)
      else add(this.metaFieldAtomMap.get(id as keyof S.Meta))
      return
    }
    if (root !== GRAPHS) return
    if (keys.length === 1) {
      this.graphAtomMap.forEach(add)
      this.graphFieldAtomMap.forEach((fields) => fields.forEach(add))
      changed.add(this.graphsAtom)
      changed.add(this.graphsResetAtom)
      return
    }
    if (typeof id !== 'string') return

    add(this.graphAtomMap.get(id))
    const fields = this.graphFieldAtomMap.get(id)
    if (keys.length >= 3) {
      add(fields?.get(String(field)))
      return
    }

    fields?.forEach(add)
    if (type === 'remove') {
      this.graphAtomMap.delete(id)
      this.graphFieldAtomMap.delete(id)
    }
    if (type !== 'replace') changed.add(this.graphsAtom)
  }
}
