import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { Disposer } from '@gitborlando/toolkit/disposer'
import type { YPlain, YPlainChange, YPlainPatch } from '@gitborlando/y-plain'
import {
  action,
  createAtom,
  makeObservable,
  observable,
  runInAction,
  type IAtom,
} from 'mobx'
import {
  YDocCodec,
  type StructureChange,
  DocIntegrity,
  type DocIntegrityReport,
} from '@sigma/doc-core'
import { DocIndex } from 'src/editor/doc/doc-index'
import { GRAPHS, Y_STATE_LOCAL_ORIGIN } from 'src/shared/constant'
import { IndexeddbPersistence } from 'y-indexeddb'
import * as Y from 'yjs'

export type YDocPatch = YPlainPatch

export type DocumentChange = {
  readonly patches: readonly YDocPatch[]
  readonly structure: StructureChange
  readonly origin: unknown
}

export type DocumentProjection = (change: DocumentChange) => void

export class YDoc extends Service {
  yDoc!: Y.Doc
  @observable.ref plain!: YPlain<S.Doc>
  persistence?: IndexeddbPersistence
  @observable.ref integrityReport?: DocIntegrityReport
  @observable readOnlyReason:
    | 'corrupted'
    | 'permission'
    | 'deleted'
    | 'auth-expired'
    | null = null
  private disposed = false

  private readonly docScope = new Disposer()
  private projection?: { apply: DocumentProjection }
  private pendingChanges?: DocumentChange[]

  private metaFieldAtomMap = new Map<keyof S.Meta, IAtom>()
  private graphAtomMap = new Map<ID, IAtom>()
  private graphFieldAtomMap = new Map<ID, Map<string, IAtom>>()
  private graphsAtom = createAtom('YDoc.graphs')

  constructor(private readonly docIndex = inject(DocIndex)) {
    super()
    autoBind(makeObservable(this))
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

  get doc() {
    return this.plain.state
  }

  get readOnly() {
    return (
      this.integrityReport?.status === 'corrupted' || this.readOnlyReason !== null
    )
  }

  @action setReadOnlyReason(reason: YDoc['readOnlyReason']) {
    this.readOnlyReason = reason
  }

  get saveBlocked() {
    return this.readOnly
  }

  @action checkIntegrity({ allowRepair = true } = {}) {
    let report = DocIntegrity.inspect(this.doc)
    if (allowRepair && report.status === 'repairable') {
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
    const persistence = persist ? new IndexeddbPersistence(id, yDoc) : undefined
    if (persistence) await persistence.whenSynced

    if (this.disposed) {
      void persistence?.destroy()
      yDoc.destroy()
      return
    }

    this.bind(yDoc, YDocCodec.open(yDoc, seed))
    this.persistence = persistence
  }

  async clearPersistence() {
    const persistence = this.persistence
    this.persistence = undefined
    await persistence?.clearData()
  }

  override dispose() {
    this.disposed = true
    this.projection = undefined
    this.pendingChanges = undefined
    this.docScope.dispose()
    super.dispose()
  }

  @action private bind(yDoc: Y.Doc, plain: YPlain<S.Doc>) {
    this.docScope.dispose()
    this.integrityReport = undefined
    this.readOnlyReason = null
    this.yDoc = yDoc
    this.plain = autoBind(plain)
    this.docIndex.rebuild(this.doc.graphs ?? {})

    this.docScope.register(
      this.plain.observe(),
      this.plain.subscribe(this.distribute),
    )
    this.docScope.register(() => {
      this.persistence = undefined
      this.graphAtomMap.clear()
      this.graphFieldAtomMap.clear()
      this.metaFieldAtomMap.clear()
      yDoc.destroy()
    })
  }

  transact(callback: () => void, origin: unknown = Y_STATE_LOCAL_ORIGIN) {
    this.plain.transact(origin, callback)
  }

  onUpdate(listener: (update: Uint8Array, origin: unknown) => void) {
    const doc = this.yDoc
    doc.on('update', listener)
    return () => doc.off('update', listener)
  }

  attachProjection(projection: DocumentProjection): () => void {
    if (this.projection) throw new Error('Document projection already attached')

    const binding = { apply: projection }
    this.projection = binding
    return () => {
      if (this.projection === binding) this.projection = undefined
    }
  }

  runProjectionScope<T>(fn: () => T): T {
    if (this.pendingChanges) return fn()

    return runInAction(() => {
      const changes: DocumentChange[] = []
      this.pendingChanges = changes
      try {
        return fn()
      } finally {
        this.pendingChanges = undefined
        if (changes.length) this.projection?.apply(this.mergeChanges(changes))
      }
    })
  }

  private mergeChanges(changes: DocumentChange[]): DocumentChange {
    if (changes.length === 1) return changes[0]

    const patches = changes.flatMap((change) => change.patches)
    const origin = changes.at(-1)!.origin
    const structure = this.mergeStructure(changes.map((change) => change.structure))
    return { patches, origin, structure }
  }

  private mergeStructure(structures: StructureChange[]): StructureChange {
    const reset = structures.find((change) => change.reset)
    if (reset) return reset

    const { initialParents, affectedParentIds, reorderedNodeIds } =
      this.collectStructure(structures)
    const addedIds = new Set<string>()
    const removedIds = new Set<string>()
    const movedIds = new Set<string>()
    const previousParents = new Map<string, string>()

    for (const [id, previous] of initialParents) {
      const current = this.docIndex.parentOf(id)
      reorderedNodeIds.delete(id)
      if (!previous) {
        if (current) addedIds.add(id)
        continue
      }
      if (previous === current) {
        reorderedNodeIds.add(id)
        continue
      }

      previousParents.set(id, previous)
      if (current) movedIds.add(id)
      else removedIds.add(id)
    }

    return {
      reset: false,
      addedIds,
      removedIds,
      movedIds,
      reorderedNodeIds,
      affectedParentIds,
      previousParents,
    }
  }

  private collectStructure(structures: StructureChange[]) {
    // Classify each node by its first parent and its final indexed parent only.
    const initialParents = new Map<string, string | undefined>()
    const affectedParentIds = new Set<string>()
    const reorderedNodeIds = new Set<string>()
    for (const change of structures) {
      change.affectedParentIds.forEach((id) => affectedParentIds.add(id))
      change.reorderedNodeIds.forEach((id) => reorderedNodeIds.add(id))
      for (const id of change.addedIds) {
        if (!initialParents.has(id)) initialParents.set(id, undefined)
      }
      for (const [id, parent] of change.previousParents) {
        if (!initialParents.has(id)) initialParents.set(id, parent)
      }
    }

    return { initialParents, affectedParentIds, reorderedNodeIds }
  }

  private distribute = ({ patches, origin }: YPlainChange<S.Doc>) => {
    runInAction(() => {
      if (!patches.length) return

      const structure = this.docIndex.applyPatches(this.doc.graphs ?? {}, patches)

      const changed = new Set<IAtom>()
      for (const patch of patches) this.collectChangedAtoms(patch, changed)
      changed.forEach((atom) => atom.reportChanged())

      const change = { patches, structure, origin }
      if (this.pendingChanges) this.pendingChanges.push(change)
      else this.projection?.apply(change)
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
