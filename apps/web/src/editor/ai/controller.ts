import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { createZodStorage } from '@gitborlando/toolkit'
import { makeObservable, observable } from 'mobx'
import { ViewportAction } from 'src/editor/action/viewport'
import { AiEdit } from 'src/editor/ai/apply-edit'
import { requestAiEdit, requestAiHtml } from 'src/editor/ai/client'
import {
  clearAiDraft,
  readAiDraft,
  writeAiDraft,
  type AiDraft,
} from 'src/editor/ai/draft'
import { bakeHtmlToAiEdit } from 'src/editor/ai/html-baker'
import { HtmlSandbox } from 'src/editor/ai/html-sandbox'
import { AiPreview } from 'src/editor/ai/preview'
import { readAiPage, readAiPageMarker } from 'src/editor/ai/read-page'
import { aiConfigSchema, type AiConfig, type AiTarget } from 'src/editor/ai/schema'
import { Select } from 'src/editor/select'
import { Session } from 'src/editor/session'
import { YDoc } from 'src/editor/y-adapter/y-doc'

const storage = createZodStorage('editor.ai', aiConfigSchema)

const defaultConfig = (): AiConfig => ({
  baseURL: 'https://api.openai.com/v1',
  model: '',
  apiKey: '',
})

type Generation = {
  controller: AbortController
  doc: YDoc['yDoc']
  sessionId: string
  pageId: string
}
type Pending = AiDraft & Generation
type HtmlGeneration = Generation & { html: string; prompt: string }

// One generation: read the page, stream a completion, preview it, then commit once.
export class AiController extends Service {
  @observable phase: 'idle' | 'streaming' = 'idle'
  @observable target: AiTarget = 'new'
  @observable prompt = ''
  @observable message = ''
  @observable.ref config: AiConfig = defaultConfig()

  private request?: AbortController
  private pending?: Pending
  private pendingHtml?: HtmlGeneration
  private sandbox?: HtmlSandbox

  constructor(
    private readonly aiEdit = inject(AiEdit),
    private readonly aiPreview = inject(AiPreview),
    private readonly yDoc = inject(YDoc),
    private readonly select = inject(Select),
    private readonly session = inject(Session),
    private readonly viewportAction = inject(ViewportAction),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(() => {
      this.request?.abort()
      this.request = undefined
      this.sandbox?.dispose()
    })
    const saved = storage.read()
    if (saved) this.config = saved
    if (localStorage.getItem('editor.ai.target') === 'current')
      this.target = 'current'
  }

  get busy() {
    return this.phase !== 'idle'
  }

  attach() {
    this.restore()
    return () => this.detach()
  }

  setPrompt(value: string) {
    this.prompt = value
  }

  setTarget(value: string) {
    if (value !== 'new' && value !== 'current') return
    this.target = value
    localStorage.setItem('editor.ai.target', value)
  }

  setConfig(key: keyof AiConfig, value: string) {
    this.config = { ...this.config, [key]: value }
    storage.save(this.config)
  }

  stop() {
    this.request?.abort()
    // The HTML request owns the asynchronous bake, including after an abort.
    if (this.pendingHtml) return
    try {
      if (this.savePartial()) this.message = t('AI partial saved')
    } catch (error) {
      this.reportError(error)
    }
    this.finish()
  }

  async send() {
    if (this.busy) return
    try {
      if (this.pending?.operations.length && !this.savePartial()) return
    } catch (error) {
      this.reportError(error)
      return
    }
    const controller = new AbortController()
    this.request = controller
    this.phase = 'streaming'
    this.message = ''
    const generation = {
      controller,
      sessionId: this.session.sessionId,
      doc: this.yDoc.yDoc,
      pageId: this.select.selectPageId,
    }
    await this.stream(generation, this.target)
  }

  private async stream(generation: Generation, editScope: AiTarget) {
    const { controller } = generation
    let timer: ReturnType<typeof setTimeout> | undefined
    const resetTimer = () => {
      clearTimeout(timer)
      timer = setTimeout(() => controller.abort(), 180000)
    }
    resetTimer()
    try {
      if (editScope === 'new') await this.streamHtml(generation, resetTimer)
      else await this.streamEdit(generation, resetTimer)
    } catch (error) {
      if (this.isCurrent(generation)) this.recover(error)
    } finally {
      clearTimeout(timer)
      if (this.request === controller) this.finish()
    }
  }

  private async streamHtml(generation: Generation, onActivity: () => void) {
    const pending = { ...generation, html: '', prompt: this.prompt }
    this.pendingHtml = pending
    this.aiPreview.beginHtml()
    let lastPreview = -Infinity
    let partial = false
    try {
      pending.html = await requestAiHtml(
        this.config,
        pending.prompt,
        generation.controller.signal,
        (html) => {
          if (!this.isCurrent(generation) || generation.controller.signal.aborted)
            return
          pending.html = html
          const now = performance.now()
          if (now - lastPreview < 80) return
          lastPreview = now
          this.aiPreview.updateHtml(html)
        },
        onActivity,
      )
    } catch (error) {
      if (!pending.html) throw error
      partial = true
    }
    if (!this.isCurrent(generation)) return
    await this.commitHtml(pending, partial || generation.controller.signal.aborted)
  }

  private async commitHtml(pending: HtmlGeneration, partial: boolean) {
    const sandbox = new HtmlSandbox()
    this.sandbox = sandbox
    try {
      await sandbox.ready
      if (!this.isCurrent(pending)) return
      sandbox.render(pending.html)
      const edit = bakeHtmlToAiEdit(sandbox, pending.prompt)
      if (!edit.operations.length) throw new Error(t('Edit failed'))
      this.message = this.aiEdit.apply(edit, 'new', pending.pageId)
      if (partial) this.message = t('AI partial saved')
      this.fitNewPage(pending.sessionId, pending.doc, this.select.selectPageId)
    } finally {
      sandbox.dispose()
      this.sandbox = undefined
    }
  }

  private async streamEdit(generation: Generation, onActivity: () => void) {
    const { pageId, controller } = generation
    const snapshot = readAiPage(this.yDoc.doc, pageId)
    const marker = readAiPageMarker(this.yDoc.doc, pageId)
    this.aiPreview.begin('current', snapshot)
    const pending: Pending = {
      ...generation,
      operations: [],
      target: 'current',
      marker,
    }
    this.pending = pending
    const result = await requestAiEdit(
      this.config,
      this.prompt,
      snapshot,
      controller.signal,
      this.editProgress(pending),
      onActivity,
    )
    if (!this.isCurrent(generation)) return
    if (controller.signal.aborted)
      throw new Error(t('Network request failed or timed out'))

    this.message = this.aiEdit.apply(result, 'current', pageId, marker)
    this.pending = undefined
    this.clearDraft()
  }

  private editProgress(pending: Pending) {
    let lastPreview = 0
    let lastDraft = 0
    return (operations: unknown[]) => {
      if (!this.isCurrent(pending) || pending.controller.signal.aborted) return
      pending.operations = operations
      const now = Date.now()
      if (now - lastDraft >= 500) {
        lastDraft = now
        this.writeDraft()
      }
      if (now - lastPreview >= 100) {
        lastPreview = now
        this.aiPreview.update([...operations])
      }
    }
  }

  private isCurrent(generation: Generation) {
    return (
      this.request === generation.controller &&
      this.session.sessionId === generation.sessionId &&
      this.yDoc.yDoc === generation.doc
    )
  }

  private recover(error: unknown) {
    this.writeDraft()
    try {
      if (this.savePartial()) this.message = t('AI partial saved')
      else this.reportError(error)
    } catch (saveError) {
      this.reportError(saveError)
    }
  }

  private reportError(error: unknown) {
    this.message = error instanceof Error ? error.message : t('Edit failed')
  }

  private finish() {
    if (!this.pending?.operations.length) this.pending = undefined
    this.pendingHtml = undefined
    this.aiPreview.clear()
    this.request = undefined
    this.phase = 'idle'
  }

  // Unmount keeps the controller so the aborted send can still commit a partial edit.
  private detach() {
    this.writeDraft()
    this.request?.abort()
    this.aiPreview.clear()
  }

  private restore() {
    try {
      const saved = readAiDraft(this.session.sessionId)
      if (!saved) return
      this.pending = {
        ...saved,
        controller: new AbortController(),
        doc: this.yDoc.yDoc,
      }
      if (
        saved.target === 'current' &&
        readAiPageMarker(this.yDoc.doc, saved.pageId) === saved.marker &&
        this.select.selectPageId !== saved.pageId
      )
        this.select.selectPage(saved.pageId)
      if (this.savePartial()) this.message = t('AI partial restored')
    } catch {
      this.message = t('AI partial recovery failed')
    }
  }

  private savePartial() {
    const current = this.pending
    if (!current?.operations.length) return false
    if (
      this.session.sessionId !== current.sessionId ||
      this.yDoc.yDoc !== current.doc
    )
      return false
    this.aiEdit.apply(
      { summary: t('AI partial edit'), operations: current.operations },
      current.target,
      current.pageId,
      current.marker,
    )
    this.pending = undefined
    this.clearDraft()
    if (current.target === 'new')
      this.fitNewPage(current.sessionId, current.doc, this.select.selectPageId)
    return true
  }

  private fitNewPage(sessionId: string, doc: YDoc['yDoc'], pageId: string) {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (
          this.session.sessionId === sessionId &&
          this.yDoc.yDoc === doc &&
          this.select.selectPageId === pageId
        )
          this.viewportAction.zoomToFitAll()
      }),
    )
  }

  private writeDraft() {
    const current = this.pending
    if (!current?.operations.length) return
    writeAiDraft(this.session.sessionId, {
      operations: current.operations,
      target: current.target,
      pageId: current.pageId,
      marker: current.marker,
      sessionId: current.sessionId,
    })
  }

  private clearDraft() {
    clearAiDraft(this.session.sessionId)
  }
}
