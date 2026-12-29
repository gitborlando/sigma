import autoBind from 'auto-bind'
import { action, makeObservable, observable } from 'mobx'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { Undo } from 'src/editor/action/undo'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { GRAPHS } from 'src/shared/constant'

export class StageTextEditor extends Service {
  @observable editingNodeId = ''
  @observable draftContent = ''
  private initialContent = ''

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly undo = inject(Undo),
    private readonly elemDrawer = inject(ElemDrawer),
  ) {
    super()
    autoBind(makeObservable(this))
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

  cancelIfMissing(isValid: (id: string) => boolean) {
    if (this.editingNodeId && !isValid(this.editingNodeId)) this.cancel()
  }

  @action cancel() {
    this.editingNodeId = ''
    this.draftContent = ''
    this.initialContent = ''
  }
}
