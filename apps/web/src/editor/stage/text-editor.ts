import autoBind from 'auto-bind'
import { action, makeObservable, observable } from 'mobx'
import { Service, inject } from '@gitborlando/di-service'
import { YDoc } from 'src/editor/y-adapter/y-doc'

export class StageTextEditor extends Service {
  @observable editingNodeId = ''
  @observable draftContent = ''
  private initialContent = ''

  constructor(private readonly yDoc = inject(YDoc)) {
    super()
    autoBind(makeObservable(this))
  }

  @action start(nodeId: ID) {
    if (this.yDoc.readOnly || nodeId === this.editingNodeId) return

    const node = this.yDoc.doc.graphs[nodeId]
    if (node?.type !== 'node' || node.variant !== 'text') return

    this.initialContent = node.content
    this.draftContent = node.content
    this.editingNodeId = nodeId
  }

  @action updateDraft(content: string) {
    this.draftContent = content
  }

  @action consumeDraft() {
    if (!this.editingNodeId) return
    if (this.yDoc.readOnly) {
      this.cancel()
      return
    }

    const nodeId = this.editingNodeId
    const content = this.draftContent
    const changed = content !== this.initialContent
    this.cancel()
    return { nodeId, content, changed }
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
