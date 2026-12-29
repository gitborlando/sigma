import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { Signal } from '@gitborlando/signal'
import equal from 'fast-deep-equal'
import {
  comparer,
  computed,
  intercept,
  makeObservable,
  observable,
  runInAction,
  untracked,
} from 'mobx'
import { DocFinder } from 'src/editor/doc/finder'
import { YDoc } from 'src/editor/y-adapter/y-doc'

export type SelectState = { selection: Selection; selectPageId: ID | '' }

export type Selection = Record<string, boolean>

export class Select extends Service {
  @observable.ref selection: Selection = {}
  @observable selectPageId: ID | '' = ''
  afterSelect = Signal.create<void>()

  constructor(
    private readonly docFinder = inject(DocFinder),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(
      intercept(this, 'selection', (change) => {
        change.newValue = this.omitMissing(change.newValue)
        return change
      }),
      this.yDoc.settler$.hook(this.dropMissingSelection),
    )
  }

  @computed({ equals: comparer.shallow }) get selectIds() {
    const graphs = this.yDoc.observedGraphs()
    return Object.keys(this.selection).filter((id) => graphs[id]?.type === 'node')
  }

  @computed({ equals: comparer.shallow }) get observedSelectedNodes() {
    return this.selectIds.map((id) => this.yDoc.observedGraph(id) as S.Node)
  }

  getSelectedNodes() {
    const selectIds = untracked(() => this.selectIds)
    return selectIds.map((id) => this.docFinder.findNode(id))
  }

  getSelectedPage() {
    return this.docFinder.findPage(untracked(() => this.selectPageId))
  }

  select(id: ID) {
    if (this.selection[id]) return

    this.selection = { ...this.selection, [id]: true }
  }

  unselect(id: ID) {
    if (!this.selection[id]) return

    const selection = { ...this.selection }
    delete selection[id]
    this.selection = selection
  }

  clearSelect() {
    if (Object.keys(this.selection).length === 0) return

    this.selection = {}
  }

  replaceSelection(selection: Selection) {
    if (equal(this.selection, selection)) return

    this.selection = { ...selection }
  }

  appendSelection(selection: Selection) {
    this.replaceSelection({ ...this.selection, ...selection })
  }

  private dropMissingSelection = () => {
    const next = this.omitMissing(this.selection)
    if (next !== this.selection) this.selection = next
  }

  private omitMissing(value: Selection) {
    if (!this.yDoc.plain) return value

    const graphs = this.yDoc.doc.graphs
    let next = value
    for (const id of Object.keys(value)) {
      if (graphs[id]) continue
      if (next === value) next = { ...value }
      delete next[id]
    }
    return next
  }

  selectPage(id: ID) {
    if (this.selectPageId === id && Object.keys(this.selection).length === 0) return

    runInAction(() => {
      this.selectPageId = id
      this.selection = {}
    })
  }

  getSnapshot(): SelectState {
    return { selection: { ...this.selection }, selectPageId: this.selectPageId }
  }

  restoreSnapshot(state: SelectState) {
    const pageIds = this.yDoc.doc.meta.pageIds
    runInAction(() => {
      this.selectPageId = pageIds.includes(state.selectPageId)
        ? state.selectPageId
        : (pageIds[0] ?? '')
      this.replaceSelection(state.selection)
    })
  }
}
