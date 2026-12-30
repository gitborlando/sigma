import autoBind from 'auto-bind'
import { action, computed, makeObservable, observable } from 'mobx'
import { Service, inject } from '@gitborlando/di-service'
import { YDoc } from 'src/editor/y-adapter/y-doc'

export class StageTextEditor extends Service {
  @observable editingNodeId = ''
  @observable draftContent = ''
  @observable private initialContent = ''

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

  @computed get hasRemoteConflict() {
    if (!this.editingNodeId) return false

    const node = this.yDoc.observedGraph(this.editingNodeId)
    return (
      node?.type === 'node' &&
      node.variant === 'text' &&
      node.content !== this.initialContent
    )
  }

  @action adoptRemote() {
    this.cancel()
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
    const remoteChanged = this.hasRemoteConflict
    this.cancel()
    return { nodeId, content, changed, remoteChanged }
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
