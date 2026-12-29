import autoBind from 'auto-bind'
import { action, makeObservable, observable, reaction } from 'mobx'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { Undo } from 'src/editor/action/undo'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'

export class StageTextEditor extends Service {
  @observable editingNodeId = ''
  @observable draftContent = ''
  private initialContent = ''

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly select = inject(Select),
    private readonly undo = inject(Undo),
    private readonly elemDrawer = inject(ElemDrawer),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(
      reaction(() => [this.select.selectPageId, this.select.selection], this.commit),
    )
    this.effect(
      reaction(
        () => !!this.editingNodeId && !this.yDoc.observedGraph(this.editingNodeId),
        (removed) => {
          if (removed) this.commit()
        },
      ),
    )
  }

  @action start(nodeId: ID) {
    if (nodeId === this.editingNodeId) return

    const node = this.yDoc.doc.graphs[nodeId]
    if (node?.type !== 'node' || node.variant !== 'text') return

    this.commit()
    this.initialContent = node.content
    this.draftContent = node.content
    this.editingNodeId = nodeId
  }

  @action updateDraft(content: string) {
    this.draftContent = content
  }

  @action commit() {
    if (!this.editingNodeId) return

    const node = this.yDoc.doc.graphs[this.editingNodeId]
    const content = this.draftContent
    const changed = content !== this.initialContent
    this.cancel()
    if (!changed || node?.type !== 'node' || node.variant !== 'text') return

    const lines = this.elemDrawer.textBreaker.breakText(
      content,
      node.width,
      node.style,
    )
    const height = lines.length * node.style.lineHeight
    this.yDoc.transact(() => {
      this.yDoc.set<S.Text>([GRAPHS, node.id, 'content'], content)
      if (height > node.height)
        this.yDoc.set<S.Text>([GRAPHS, node.id, 'height'], height)
    })
    this.undo.track('state', t('edit text'))
  }

  @action cancel() {
    this.editingNodeId = ''
    this.draftContent = ''
    this.initialContent = ''
  }
}
