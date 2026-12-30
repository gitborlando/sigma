import { type IXY, XY } from '@gitborlando/geo'
import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { listen } from '@gitborlando/utils/browser'
import { AuthAPI, StorageAPI } from '@sigma/api'
import { nanoid } from 'nanoid'
import { NodeAction } from 'src/editor/action/node'
import { extractSvgMarkup } from 'src/editor/action/svg-document'
import { SvgImport, type ImportedGraphic } from 'src/editor/action/svg-import'
import { Undo } from 'src/editor/action/undo'
import { DocCreator } from 'src/editor/doc/creator'
import { DocHelper } from 'src/editor/doc/helper'
import { DocMutator } from 'src/editor/doc/mutator'
import { Matrix } from 'src/editor/geometry'
import { Select } from 'src/editor/select'
import { StageEvent } from 'src/editor/stage/event'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { Uploader } from 'src/global/resource/uploader'

export const isSvgFile = (file: { type: string; name?: string }) =>
  file.type === 'image/svg+xml' || !!file.name?.toLowerCase().endsWith('.svg')

export const isImageFile = (file: { type: string; name?: string }) =>
  file.type.startsWith('image/') || isSvgFile(file)

export class ImageImport extends Service {
  private localOnly = true
  private disposed = false

  constructor(
    private readonly authAPI = inject(AuthAPI),
    private readonly storageAPI = inject(StorageAPI),
    private readonly uploader = inject(Uploader),
    private readonly nodeAction = inject(NodeAction),
    private readonly svgImport = inject(SvgImport),
    private readonly undo = inject(Undo),
    private readonly docCreator = inject(DocCreator),
    private readonly docHelper = inject(DocHelper),
    private readonly docMutator = inject(DocMutator),
    private readonly select = inject(Select),
    private readonly stageEvent = inject(StageEvent),
    private readonly stageViewport = inject(StageViewport),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(this)
    this.effect(() => {
      this.disposed = true
    })
  }

  onCanvasInited(localOnly: boolean) {
    this.localOnly = localOnly
    this.effect(listen('paste', this.onPaste))
  }

  private onPaste(event: ClipboardEvent) {
    const focused = document.activeElement
    if (
      event.defaultPrevented ||
      focused?.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
      )
    )
      return

    const clipboard = event.clipboardData
    const imageFiles = this.clipboardFiles(clipboard)
    const svgFiles = imageFiles.filter(isSvgFile)
    if (imageFiles.length) {
      event.preventDefault()
      void this.importFiles(svgFiles.length ? svgFiles : imageFiles)
      return
    }

    const markup =
      extractSvgMarkup(clipboard?.getData('image/svg+xml') ?? '') ??
      extractSvgMarkup(clipboard?.getData('text/plain') ?? '')
    if (markup) {
      event.preventDefault()
      const svg = this.svgImport.prepare(markup, 'SVG')
      if (svg && this.select.selectPageId)
        this.insertGraphics([svg], '', this.viewportCenter())
    } else if (this.nodeAction.copiedIds.length) {
      event.preventDefault()
      this.nodeAction.pasteNodes()
    }
  }

  private clipboardFiles(clipboard: DataTransfer | null) {
    const imageFiles = Array.from(clipboard?.files ?? []).filter(isImageFile)
    if (!imageFiles.length) {
      for (const entry of Array.from(clipboard?.items ?? [])) {
        const file = entry.kind === 'file' && entry.getAsFile()
        if (file && isImageFile(file)) imageFiles.push(file)
      }
    }

    return imageFiles
  }

  private viewportCenter() {
    return this.stageViewport.sceneMatrix.invertXY(
      XY.center(this.stageViewport.bound),
    )
  }

  async importFiles(files: File[], dropClientXY?: IXY) {
    const images = files.filter(isImageFile)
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
    const frameId = hitFrame ? hitFrame.id : ''

    const canUpload =
      !this.localOnly &&
      images.some((file) => !isSvgFile(file)) &&
      !!(await this.authAPI.getUser().catch(() => null))
    const prepared = await Promise.allSettled(
      images.map((file) => this.prepareGraphic(file, canUpload)),
    )
    if (this.disposed || this.select.selectPageId !== pageId) return

    const nodes = prepared.flatMap((image) =>
      image.status === 'fulfilled' && image.value ? [image.value] : [],
    )
    if (nodes.length) this.insertGraphics(nodes, frameId, center)
  }

  private insertGraphics(graphics: ImportedGraphic[], frameId: ID, center: IXY) {
    const frame = this.yDoc.doc.graphs[frameId]
    const dropFrame =
      frame?.type === 'node' && frame.variant === 'frame' ? frame : undefined
    const parent = dropFrame ?? this.select.getSelectedPage()
    const inverse =
      dropFrame && this.docHelper.getWorldRenderMatrix(dropFrame).invert()

    const roots: S.Node[] = []
    const allChildren: S.Node[] = []
    graphics.forEach(({ root: node, children }, index) => {
      const offset = index * 24
      const matrix = Matrix.identity().translate(
        center.x + offset - node.width / 2,
        center.y + offset - node.height / 2,
      )
      if (inverse) matrix.prepend(inverse)
      node.matrix = matrix.plain()
      roots.push(node)
      allChildren.push(...children)
    })
    const description = graphics.some((graphic) => graphic.svg)
      ? t('insert svg')
      : t('insert image')
    this.undo.runStep(description, () => {
      this.docMutator.batch(() => {
        this.docMutator.insertNodes(parent.id, roots)
        this.docMutator.addNodes(allChildren)
      })
      this.select.replaceSelection(
        Object.fromEntries(graphics.map(({ root }) => [root.id, true])),
      )
    })
  }

  private async prepareGraphic(
    file: File,
    canUpload: boolean,
  ): Promise<ImportedGraphic | undefined> {
    if (isSvgFile(file))
      return this.svgImport.prepare(await file.text(), file.name || 'SVG')
    return { root: await this.prepareImage(file, canUpload), children: [] }
  }

  private async prepareImage(file: File, canUpload: boolean) {
    const image = new Image()
    const url = URL.createObjectURL(file)
    try {
      image.src = url
      await image.decode()
    } finally {
      URL.revokeObjectURL(url)
    }

    const { naturalWidth, naturalHeight } = image
    const longest = Math.max(naturalWidth, naturalHeight)
    const ratio = longest > 640 ? 480 / longest : 1
    const width = Math.max(1, Math.round(naturalWidth * ratio))
    const height = Math.max(1, Math.round(naturalHeight * ratio))
    const assetUrl = await this.storeImage(file, image, canUpload, width, height)
    return this.docCreator.rect({
      name: file.name,
      width,
      height,
      fills: [this.docCreator.fillImage(assetUrl)],
    })
  }

  private async storeImage(
    file: File,
    image: HTMLImageElement,
    canUpload: boolean,
    width: number,
    height: number,
  ) {
    if (canUpload) {
      const key = nanoid(16)
      try {
        await this.storageAPI.upload(key, file)
        return key
      } catch {
        // Keep the image available offline if cloud storage is unavailable.
      }
    }

    if (file.size <= 512 * 1024) return this.uploader.readAs(file, 'DataURL')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')?.drawImage(image, 0, 0, width, height)
    return canvas.toDataURL('image/webp', 0.85)
  }
}
