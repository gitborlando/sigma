import autoBind from 'auto-bind'
import { action, makeObservable, observable } from 'mobx'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import type { IXY } from '@gitborlando/geo'
import { Disposer } from '@gitborlando/toolkit'
import { listen } from '@gitborlando/utils/browser'
import hotkeys, { type KeyHandler } from 'hotkeys-js'
import { HistoryAction } from 'src/editor/action/history'
import { NodeAction } from 'src/editor/action/node'
import { PageAction } from 'src/editor/action/page'
import { Undo } from 'src/editor/action/undo'
import { ViewportAction } from 'src/editor/action/viewport'
import { DocFinder } from 'src/editor/doc/finder'
import { DocExporter } from 'src/editor/io/exporter'
import { GraphicAsset } from 'src/editor/io/graphic-asset'
import { GraphicImporter } from 'src/editor/io/graphic-importer'
import { RenderTree } from 'src/editor/render/tree'
import { LayerNodeTree } from 'src/editor/projection/layer-tree'
import { Select } from 'src/editor/select'
import { Session } from 'src/editor/session'
import { Setting } from 'src/editor/setting'
import { StageEvent } from 'src/editor/stage/event'
import { StageInteract } from 'src/editor/stage/interact/interact'
import { StageCreate } from 'src/editor/stage/interact/create'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { toHotkeyBinding } from 'src/shared/shortcut'
import { isEditableElement } from 'src/shared/dom'

export type ICommand = {
  name: string
  callback: (context: any) => any
  shortcut?: string
  when?: () => boolean
}

type PaletteCommand = ICommand & {
  category: string
  keywords?: string
  callback: () => unknown
}

const createShortcuts = { frame: 'f', rect: 'r', ellipse: 'o', line: 'l', text: 't' }

export class Command extends Service {
  @observable paletteOpen = false
  private disposed = false

  constructor(
    private readonly docFinder = inject(DocFinder),
    private readonly pageAction = inject(PageAction),
    private readonly select = inject(Select),
    private readonly setting = inject(Setting),
    private readonly undo = inject(Undo),
    private readonly historyAction = inject(HistoryAction),
    private readonly renderTree = inject(RenderTree),
    private readonly stageInteract = inject(StageInteract),
    private readonly nodeAction = inject(NodeAction),
    private readonly stageCreate = inject(StageCreate),
    private readonly stagePen = inject(StagePen),
    private readonly stageTextEditor = inject(StageTextEditor),
    private readonly viewportAction = inject(ViewportAction),
    private readonly stageViewport = inject(StageViewport),
    private readonly docExporter = inject(DocExporter),
    private readonly graphicImporter = inject(GraphicImporter),
    private readonly stageEvent = inject(StageEvent),
    private readonly session = inject(Session),
    private readonly yDoc = inject(YDoc),
    private readonly layerNodeTree = inject(LayerNodeTree),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(
      this.bindHotkeys(),
      listen('keydown', { capture: true }, this.onPaletteKey),
      () => {
        this.disposed = true
      },
    )
  }

  @action openPalette() {
    this.paletteOpen = true
  }
  @action closePalette() {
    this.paletteOpen = false
  }
  @action togglePalette() {
    this.paletteOpen = !this.paletteOpen
  }

  private onPaletteKey(event: KeyboardEvent) {
    if (
      !(event.ctrlKey || event.metaKey) ||
      event.shiftKey ||
      event.altKey ||
      event.key.toLowerCase() !== 'k'
    )
      return

    event.preventDefault()
    if (!event.repeat) this.togglePalette()
  }

  private onRenameKey(event: KeyboardEvent) {
    if (
      this.yDoc.readOnly ||
      this.paletteOpen ||
      this.stageTextEditor.editingNodeId ||
      isEditableElement(document.activeElement) ||
      this.select.selectIds.length !== 1
    )
      return

    event.preventDefault()
    const [id] = this.select.selectIds
    this.layerNodeTree.revealNode(id)
    this.nodeAction.renamingNodeId = id
  }

  private onPenKey(event: KeyboardEvent) {
    if (
      this.paletteOpen ||
      this.stageTextEditor.editingNodeId ||
      isEditableElement(document.activeElement)
    )
      return

    if (!this.stagePen.onKeyDown(event)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  private onPaste(event: ClipboardEvent) {
    if (
      this.yDoc.readOnly ||
      event.defaultPrevented ||
      !this.select.selectPageId ||
      isEditableElement(document.activeElement)
    )
      return

    const files = GraphicAsset.extractClipboardFiles(event.clipboardData)
    if (files.length) {
      event.preventDefault()
      void this.importFiles(files)
      return
    }

    const graphic = this.graphicImporter.prepareClipboardMarkup(event.clipboardData)
    if (graphic) {
      event.preventDefault()
      this.nodeAction.insertGraphics([graphic], this.viewportCenter())
    } else if (this.nodeAction.hasClipboard) {
      event.preventDefault()
      this.nodeAction.pasteNodes()
    }
  }

  private viewportCenter() {
    return this.stageViewport.sceneMatrix.invertXY(this.stageViewport.safeCenter)
  }

  async importFiles(files: File[], dropClientXY?: IXY) {
    if (this.yDoc.readOnly) return

    const images = files.filter(GraphicAsset.isImageFile)
    const pageId = this.select.selectPageId
    if (!images.length || !pageId) return

    const center = dropClientXY
      ? this.stageViewport.toSceneXY(dropClientXY)
      : this.viewportCenter()
    const hitFrame =
      dropClientXY &&
      this.stageEvent
        .hitsAt(dropClientXY)
        .find((elem) => elem.node.variant === 'frame')
    const frameId = hitFrame?.id
    const graphics = await this.graphicImporter.prepareFiles(images, {
      allowUpload: this.session.canUploadAssets,
    })
    if (this.disposed || this.yDoc.readOnly || this.select.selectPageId !== pageId)
      return

    this.nodeAction.insertGraphics(graphics, center, frameId)
  }

  get copyPasteGroup() {
    return [
      {
        name: t('copy'),
        shortcut: 'ctrl+c',
        when: () => !!this.select.selectIds.length,
        callback: () => this.nodeAction.copySelectedNodes(),
      },
      {
        name: t('paste'),
        shortcut: 'ctrl+v',
        when: () => !this.yDoc.readOnly && this.nodeAction.hasClipboard,
        callback: () => this.nodeAction.pasteNodes(),
      },
    ]
  }

  get undoRedoGroup() {
    return [
      {
        name: t('undo'),
        shortcut: 'ctrl+z',
        when: () => !this.yDoc.readOnly && this.undo.canUndo,
        callback: this.historyAction.undo,
      },
      {
        name: t('redo'),
        shortcut: 'ctrl+shift+z',
        when: () => !this.yDoc.readOnly && this.undo.canRedo,
        callback: this.historyAction.redo,
      },
    ]
  }

  get pageGroup(): ICommand[] {
    const commands: ICommand[] = [
      {
        name: t('delete page'),
        when: () =>
          !this.yDoc.readOnly && this.yDoc.observedMeta('pageIds').length > 1,
        callback: ({ id }: IDPayload) => {
          this.pageAction.removePage(this.docFinder.findPage(id))
        },
      },
    ]

    if (this.setting.values.devMode) {
      commands.push({
        name: t('print doc of one page'),
        callback: ({ id }: IDPayload) => {
          this.pageAction.DEV_logDocOfOnePage(id)
        },
      })
    }

    return commands
  }

  get selectedEditGroup() {
    return [
      {
        name: t('create frame'),
        when: () => !this.yDoc.readOnly && !!this.select.selectIds.length,
        callback: () => {
          this.nodeAction.wrapInFrame()
        },
      },
      {
        name: t('delete'),
        shortcut: 'del',
        when: () =>
          !this.yDoc.readOnly &&
          !this.stagePen.isActive &&
          !!this.select.selectIds.length,
        callback: () => {
          this.nodeAction.deleteSelectedNodes()
        },
      },
    ]
  }

  get nodeGroup(): ICommand[] {
    const commands: ICommand[] = [
      {
        name: t('rename'),
        when: () => !this.yDoc.readOnly,
        callback: ({ id }: IDPayload) => {
          this.nodeAction.renamingNodeId = id
        },
      },
      ...this.selectedEditGroup,
    ]

    if (this.setting.values.devMode) {
      commands.push(
        {
          name: t('print doc of one page'),
          callback: () => {
            this.select.selectIds.forEach((id) =>
              console.log(this.docFinder.findNode(id)),
            )
          },
        },
        {
          name: t('print element'),
          callback: () => {
            this.select.selectIds.forEach((id) =>
              console.log(this.renderTree.findElem(id)),
            )
          },
        },
      )
    }

    return commands
  }

  get selectionGroup() {
    return [
      {
        name: t('select all nodes'),
        shortcut: 'ctrl+a',
        callback: () => this.nodeAction.selectAllNodes(),
      },
    ]
  }

  get nodeReHierarchyGroup() {
    const when = () => !this.yDoc.readOnly && !!this.select.selectIds.length
    return [
      {
        name: t('move up'),
        when,
        shortcut: 'ctrl+]',
        callback: () => this.nodeAction.reHierarchySelectedNode('up'),
      },
      {
        name: t('move down'),
        when,
        shortcut: 'ctrl+[',
        callback: () => this.nodeAction.reHierarchySelectedNode('down'),
      },
      {
        name: t('move to top'),
        when,
        shortcut: 'ctrl+alt+]',
        callback: () => this.nodeAction.reHierarchySelectedNode('top'),
      },
      {
        name: t('move to bottom'),
        when,
        shortcut: 'ctrl+alt+[',
        callback: () => this.nodeAction.reHierarchySelectedNode('bottom'),
      },
    ]
  }

  get createShapeGroup() {
    return [
      {
        name: t('select'),
        shortcut: 'v',
        callback: () => this.stageInteract.setInteraction('select'),
      },
      {
        name: t('move'),
        shortcut: 'h',
        callback: () => this.stageInteract.setInteraction('move'),
      },
      ...this.stageCreate.createTypes.map((shape) => ({
        name: t(shape),
        shortcut: createShortcuts[shape],
        when: () => !this.yDoc.readOnly,
        callback: () => this.stageInteract.startCreate(shape),
      })),
      {
        name: t('pen'),
        shortcut: 'p',
        when: () => !this.yDoc.readOnly,
        keywords: '钢笔 路径 pen path',
        callback: () => this.stageInteract.setInteraction('pen'),
      },
    ]
  }

  get viewGroup() {
    return [
      {
        name: t('zoom to fit all'),
        keywords: 'fit all zoom',
        shortcut: 'shift+1',
        callback: this.viewportAction.zoomToFitAll,
      },
      {
        name: t('zoom to fit selection'),
        keywords: 'fit selection zoom',
        shortcut: 'shift+2',
        when: () => !!this.select.selectIds.length,
        callback: this.viewportAction.zoomToFitSelection,
      },
      {
        name: t('zoom to 100'),
        keywords: 'zoom actual size',
        shortcut: 'shift+0',
        callback: () => this.stageViewport.updateZoom(1),
      },
      {
        name: t('toggle snap to grid'),
        keywords: 'toggle snap grid',
        callback: () =>
          (this.setting.values.snapToGrid = !this.setting.values.snapToGrid),
      },
    ]
  }

  get fileGroup() {
    return [
      {
        name: t('save'),
        keywords: 'save',
        shortcut: 'ctrl+s',
        when: () => this.session.mode === 'cloud' && !this.yDoc.saveBlocked,
        callback: this.session.saveCurrentFile,
      },
      {
        name: t('export PNG 1x'),
        keywords: 'export',
        callback: () => this.docExporter.exportPng(1),
      },
      {
        name: t('export PNG 2x'),
        keywords: 'export',
        callback: () => this.docExporter.exportPng(2),
      },
      {
        name: t('export SVG'),
        keywords: 'export',
        callback: this.docExporter.exportSvg,
      },
      {
        name: t('export project JSON'),
        keywords: 'export',
        callback: this.docExporter.exportJson,
      },
    ]
  }

  private get categorizedCommands(): PaletteCommand[] {
    const categorize = (
      category: string,
      commands: Omit<PaletteCommand, 'category'>[],
      keywords: string[] = [],
    ) =>
      commands.map((entry, index) => ({
        ...entry,
        category,
        keywords: entry.keywords ?? keywords[index],
      }))

    return [
      ...categorize(t('tools'), this.createShapeGroup, [
        '选择 select',
        '抓手 hand pan move',
        '画板 frame',
        '矩形 rectangle rect',
        '椭圆 ellipse',
        '直线 line',
        '文本 text',
      ]),
      ...categorize(
        t('edit'),
        [
          ...this.undoRedoGroup,
          ...this.copyPasteGroup,
          ...this.selectionGroup,
          ...this.selectedEditGroup,
        ],
        [
          '撤销 undo',
          '重做 redo',
          '复制 copy',
          '粘贴 paste',
          '全选 select all',
          '创建画板 打组 wrap frame group',
          '删除 delete backspace',
        ],
      ),
      ...categorize(t('layers'), this.nodeReHierarchyGroup, [
        '上移 move up',
        '下移 move down',
        '置顶 move to top',
        '置底 move to bottom',
      ]),
      ...categorize(t('view'), this.viewGroup),
      ...categorize(t('file and export'), this.fileGroup),
    ]
  }

  get paletteCommands() {
    return this.categorizedCommands.filter((entry) => !entry.when || entry.when())
  }

  private bindHotkeys() {
    const bindings: [string, KeyHandler][] = []
    bindings.push(['f2', this.onRenameKey])
    hotkeys('f2', this.onRenameKey)

    this.categorizedCommands.forEach(({ shortcut, callback, when }) => {
      if (!shortcut || shortcut === 'ctrl+v') return

      const binding = toHotkeyBinding(shortcut)
      const listener: KeyHandler = (event) => {
        if (this.paletteOpen || this.stageTextEditor.editingNodeId) return
        if (this.stagePen.isActive && !shortcut.includes('+')) return
        if (when && !when()) return

        event.preventDefault()
        if (event.repeat && ['ctrl+c', 'ctrl+s'].includes(shortcut)) return
        void this.execute(callback)
      }
      bindings.push([binding, listener])
      hotkeys(binding, listener)
    })

    return Disposer.combine(
      ...bindings.map(
        ([binding, listener]) =>
          () =>
            hotkeys.unbind(binding, listener),
      ),
      listen('paste', this.onPaste),
      listen('keydown', { capture: true }, this.onPenKey),
      listen('keydown', (event) => {
        if (
          event.key === 'Alt' &&
          !this.paletteOpen &&
          !this.stageTextEditor.editingNodeId
        )
          event.preventDefault()
      }),
    )
  }

  async execute(callback: () => unknown) {
    try {
      await callback()
    } catch (error) {
      console.warn('Command failed', error)
    }
  }
}
