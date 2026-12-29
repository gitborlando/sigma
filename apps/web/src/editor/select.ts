import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import equal from 'fast-deep-equal'
import {
  comparer,
  computed,
  makeObservable,
  observable,
  runInAction,
  untracked,
} from 'mobx'
import { DocFinder } from 'src/editor/doc/finder'
import { DocIndex } from 'src/editor/doc/doc-index'
import { YDoc } from 'src/editor/y-adapter/y-doc'

export type SelectState = { selection: Selection; selectPageId: ID | '' }

export type Selection = Record<string, boolean>

export class Select extends Service {
  @observable.ref selection: Selection = {}
  @observable selectPageId: ID | '' = ''

  constructor(
    private readonly docFinder = inject(DocFinder),
    private readonly yDoc = inject(YDoc),
    private readonly docIndex = inject(DocIndex),
  ) {
    super()
    autoBind(makeObservable(this))
  }

  @computed({ equals: comparer.shallow }) get selectIds() {
    const graphs = this.yDoc.observedGraphs()
    return Object.keys(this.selection).filter((id) => graphs?.[id]?.type === 'node')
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

    this.setSelection({ ...this.selection, [id]: true })
  }

  unselect(id: ID) {
    if (!this.selection[id]) return

    const selection = { ...this.selection }
    delete selection[id]
    this.setSelection(selection)
  }

  clearSelect() {
    if (Object.keys(this.selection).length === 0) return

    this.setSelection({})
  }

  replaceSelection(selection: Selection) {
    if (equal(this.selection, selection)) return

    this.setSelection({ ...selection })
  }

  appendSelection(selection: Selection) {
    this.replaceSelection({ ...this.selection, ...selection })
  }

  pruneMissing(isAllowed?: (id: string) => boolean) {
    const { graphs, meta } = this.yDoc.doc
    const previousPageId = this.selectPageId
    const isPage = (id: string) =>
      !!id && graphs?.[id]?.type === 'page' && graphs[id].id === id
    if (!isPage(previousPageId)) {
      const pageIds = Array.isArray(meta?.pageIds) ? meta.pageIds : []
      this.selectPageId = pageIds.find(isPage) ?? ''
    }

    this.setSelection(
      this.selection,
      isAllowed ?? ((id) => this.docIndex.isInPage(id, this.selectPageId)),
    )
    return previousPageId !== this.selectPageId
  }

  private setSelection(selection: Selection, isAllowed?: (id: string) => boolean) {
    this.selection = this.omitMissing(selection, isAllowed)
  }

  private omitMissing(value: Selection, isAllowed?: (id: string) => boolean) {
    if (!this.yDoc.plain) return value

    const graphs = this.yDoc.doc.graphs
    let next = value
    for (const id of Object.keys(value)) {
      if (graphs?.[id]?.type === 'node' && (!isAllowed || isAllowed(id))) continue
      if (next === value) next = { ...value }
      delete next[id]
    }
    return next
  }

  selectPage(id: ID) {
    if (this.selectPageId === id && Object.keys(this.selection).length === 0) return

    runInAction(() => {
      this.selectPageId = id
      this.setSelection({})
    })
  }

  getSnapshot(): SelectState {
    return { selection: { ...this.selection }, selectPageId: this.selectPageId }
  }

  restoreSnapshot(state: SelectState) {
    const pageIds = this.yDoc.doc.meta.pageIds
    const targetPageId = pageIds.includes(state.selectPageId)
      ? state.selectPageId
      : (pageIds[0] ?? '')
    runInAction(() => {
      this.selectPageId = targetPageId
      this.setSelection({ ...state.selection }, (id) =>
        this.docIndex.isInPage(id, targetPageId),
      )
    })
  }
}
