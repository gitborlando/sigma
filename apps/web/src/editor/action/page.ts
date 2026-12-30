import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { DocCreator } from 'src/editor/doc/creator'
import { DocFinder } from 'src/editor/doc/finder'
import { Undo } from 'src/editor/action/undo'
import { DocGuards } from 'src/editor/doc/guards'
import { DocMutator } from 'src/editor/doc/mutator'
import { EditorProjection } from 'src/editor/projection/sync'
import { Select } from 'src/editor/select'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StagePen } from 'src/editor/stage/interact/pen'
import { NodeAction } from 'src/editor/action/node'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DocIndex } from 'src/editor/doc/doc-index'

export class PageAction extends Service {
  constructor(
    private readonly docFinder = inject(DocFinder),
    private readonly docCreator = inject(DocCreator),
    private readonly yDoc = inject(YDoc),
    private readonly docIndex = inject(DocIndex),
    private readonly docMutator = inject(DocMutator),
    private readonly undo = inject(Undo),
    private readonly select = inject(Select),
    private readonly nodeAction = inject(NodeAction),
    private readonly stagePen = inject(StagePen),
    private readonly stageGuides = inject(StageGuides),
    private readonly stageViewport = inject(StageViewport),
    private readonly editorProjection = inject(EditorProjection),
  ) {
    super()
    autoBind(this)
  }

  switchPage(
    pageId: ID,
    options?: {
      trackUndo?: boolean
      animateViewport?: boolean
      commitEdit?: boolean
    },
  ) {
    const page = this.yDoc.doc.graphs[pageId]
    if (!DocGuards.isPage(page) || page.id !== pageId) return
    if (
      pageId === this.select.selectPageId &&
      !Object.keys(this.select.selection).length
    )
      return

    if (options?.commitEdit !== false) {
      this.nodeAction.commitTextEdit()
      this.stagePen.commitActiveEdit()
    }

    const switchPage = () => {
      this.stageGuides.clearMoveGuides()
      const hasPrevPage = !!this.select.selectPageId
      this.select.selectPage(pageId)
      this.stageViewport.switchToPage(pageId, {
        animate: options?.animateViewport ?? hasPrevPage,
      })
      this.editorProjection.showPage()
    }
    if (options?.trackUndo)
      this.undo.runStep(t('select page'), switchPage, { type: 'client' })
    else switchPage()
  }

  renameDoc(name: string) {
    this.undo.untrack(() => this.docMutator.setDocName(name))
  }

  setPageBackground(pageId: ID, color: string) {
    const background = color.trim().toUpperCase()
    if (this.docFinder.findPage(pageId).background === background) return

    this.undo.runStep(
      t('change canvas background'),
      () => this.docMutator.setPageBackground(pageId, background),
      { type: 'state' },
    )
  }

  addPage(page = this.docCreator.page()) {
    this.nodeAction.commitTextEdit()
    this.stagePen.commitActiveEdit()
    this.undo.runStep(t('add and select page'), () => {
      this.docMutator.addPage(page)
      this.switchPage(page.id, {
        trackUndo: false,
        animateViewport: true,
        commitEdit: false,
      })
    })
  }

  removePage = (page: S.Page) => {
    if (this.yDoc.readOnly) return

    const doc = this.yDoc.doc
    const pageIds = doc.meta.pageIds
    const pageIndex = pageIds.indexOf(page.id)
    const currentPage = doc.graphs[page.id]
    if (pageIds.length <= 1 || pageIndex < 0 || !DocGuards.isPage(currentPage))
      return

    const nextPageId = pageIndex === 0 ? pageIds[1] : pageIds[0]
    this.nodeAction.commitTextEdit()
    this.stagePen.commitActiveEdit()
    this.undo.runStep(t('delete page'), () => {
      this.switchPage(nextPageId, {
        trackUndo: false,
        animateViewport: true,
        commitEdit: false,
      })
      this.docMutator.removePage(page.id)
    })
  }

  DEV_logDocOfOnePage = (id: ID) => {
    const curPage = this.docFinder.findPage(id)
    const nodes: Record<ID, S.Node> = {}
    const findNodes = (id: string) => {
      const node = this.docFinder.findNode(id)
      nodes[node.id] = node
      if (DocGuards.isParent(node)) {
        this.docIndex
          .childIds(node.id)
          .map((id) => this.docFinder.findNode(id))
          .forEach((node) => (nodes[node.id] = node))
      }
    }
    this.docIndex.childIds(curPage.id).forEach(findNodes)

    console.log({ meta: this.yDoc.doc.meta, page: curPage, ...nodes })
  }
}
