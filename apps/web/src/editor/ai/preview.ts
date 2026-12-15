import { Service } from '@gitborlando/di-service'
import { makeObservable, observable } from 'mobx'
import { projectAiPreview, type AiPreviewScene } from 'src/editor/ai/preview-scene'
import type { AiPageSnapshot, AiTarget } from 'src/editor/ai/schema'

@reflection
export class AiPreview extends Service {
  @observable mode: 'none' | 'scene' | 'html' = 'none'
  @observable html = ''
  @observable.ref scene?: AiPreviewScene

  private target: AiTarget = 'new'
  private snapshot?: AiPageSnapshot

  constructor() {
    super()
    makeObservable(this)
  }

  begin(target: AiTarget, snapshot?: AiPageSnapshot) {
    this.target = target
    this.snapshot = snapshot
    this.mode = 'scene'
    this.html = ''
    this.scene = projectAiPreview(target, snapshot, [])
  }

  update(operations: unknown[]) {
    if (this.mode !== 'scene') return
    this.scene = projectAiPreview(this.target, this.snapshot, operations)
  }

  beginHtml() {
    this.clear()
    this.mode = 'html'
  }

  updateHtml(html: string) {
    if (this.mode === 'html') this.html = html
  }

  clear() {
    this.mode = 'none'
    this.html = ''
    this.scene = undefined
    this.snapshot = undefined
  }
}
