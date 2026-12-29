import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { DocCreator } from 'src/editor/doc/creator'
import { DocFinder } from 'src/editor/doc/finder'
import { Undo } from 'src/editor/action/undo'
import { DocGuards } from 'src/editor/doc/guards'
import { createGraphTraverse } from 'src/editor/doc/traverse'
import { Select } from 'src/editor/select'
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
  ) {
    super()
    autoBind(this)
  }

  addPage(page = this.docCreator.page()) {
    this.yDoc.transact(() => {
      this.yDoc.set<S.Page>([GRAPHS, page.id], page)
      this.yDoc.insert<S.Meta>(['meta', 'pageIds'], page.id)
    })
    this.select.selectPage(page.id)
    this.undo.track('all', t('add and select page'))
  }

  removePage = (page: S.Page) => {
    const doc = this.yDoc.doc
    const pageIds = doc.meta.pageIds
    const pageIndex = pageIds.indexOf(page.id)
    const currentPage = doc.graphs[page.id]
    if (pageIds.length <= 1 || pageIndex < 0 || !DocGuards.isPage(currentPage))
      return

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
    this.select.selectPage(this.yDoc.doc.meta.pageIds[0])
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
