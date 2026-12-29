import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { DocCreator } from 'src/editor/doc/creator'
import { DocFinder } from 'src/editor/doc/finder'
import { Undo } from 'src/editor/action/undo'
import { DocGuards } from 'src/editor/doc/guards'
import { createGraphTraverse } from 'src/editor/doc/traverse'
import { EditorProjection } from 'src/editor/projection'
import { Select } from 'src/editor/select'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DocIndex } from 'src/editor/doc/doc-index'
import { GRAPHS } from 'src/shared/constant'

export class PageAction extends Service {
  constructor(
    private readonly docFinder = inject(DocFinder),
    private readonly docCreator = inject(DocCreator),
    private readonly yDoc = inject(YDoc),
    private readonly docIndex = inject(DocIndex),
    private readonly undo = inject(Undo),
    private readonly select = inject(Select),
    private readonly stageTextEditor = inject(StageTextEditor),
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
      this.stageTextEditor.commit()
      this.stagePen.commitActiveEdit()
    }
    this.stageGuides.clearMoveGuides()
    const hasPrevPage = !!this.select.selectPageId
    this.select.selectPage(pageId)
    this.stageViewport.switchToPage(pageId, {
      animate: options?.animateViewport ?? hasPrevPage,
    })
    this.editorProjection.showPage()
    if (options?.trackUndo) this.undo.track('client', t('select page'))
  }

  addPage(page = this.docCreator.page()) {
    this.stageTextEditor.commit()
    this.stagePen.commitActiveEdit()
    this.yDoc.transact(() => {
      this.yDoc.set<S.Page>([GRAPHS, page.id], page)
      this.yDoc.insert<S.Meta>(['meta', 'pageIds'], page.id)
    })
    this.switchPage(page.id, {
      trackUndo: false,
      animateViewport: true,
      commitEdit: false,
    })
    this.undo.track('all', t('add and select page'))
  }

  removePage = (page: S.Page) => {
    const doc = this.yDoc.doc
    const pageIds = doc.meta.pageIds
    const pageIndex = pageIds.indexOf(page.id)
    const currentPage = doc.graphs[page.id]
    if (pageIds.length <= 1 || pageIndex < 0 || !DocGuards.isPage(currentPage))
      return

    const nextPageId = pageIndex === 0 ? pageIds[1] : pageIds[0]
    this.switchPage(nextPageId, { trackUndo: false, animateViewport: true })
    this.yDoc.transact(() => {
      createGraphTraverse({
        getDoc: () => doc,
        getChildIds: this.docIndex.childIds,
        leave: ({ graph }) => {
          this.yDoc.delete([GRAPHS, graph.id])
        },
      })(this.docIndex.childIds(currentPage.id))
      this.yDoc.delete<S.Page>([GRAPHS, page.id])
      this.yDoc.delete<S.Meta>(['meta', 'pageIds', pageIndex])
    })
    this.undo.track('all', t('delete page'))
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
