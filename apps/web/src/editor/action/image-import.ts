import { Service, inject } from '@gitborlando/di-service'
import { listen } from '@gitborlando/utils/browser'
import { AuthAPI, StorageAPI } from '@sigma/api'
import { nanoid } from 'nanoid'
import { NodeAction } from 'src/editor/action/node'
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

export const isImageFile = (file: { type: string }) => file.type.startsWith('image/')

export class ImageImport extends Service {
  private localOnly = true
  private disposed = false

  constructor(
    private readonly authAPI = inject(AuthAPI),
    private readonly storageAPI = inject(StorageAPI),
    private readonly uploader = inject(Uploader),
    private readonly nodeAction = inject(NodeAction),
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
    const imageFiles = Array.from(clipboard?.files ?? []).filter(isImageFile)
    if (!imageFiles.length) {
      for (const entry of Array.from(clipboard?.items ?? [])) {
        const file = entry.kind === 'file' && entry.getAsFile()
        if (file && isImageFile(file)) imageFiles.push(file)
      }
    }

    if (!imageFiles.length && !this.nodeAction.copiedIds.length) return
    event.preventDefault()
    if (imageFiles.length) void this.importFiles(imageFiles)
    else this.nodeAction.pasteNodes()
  }

  async importFiles(files: File[], dropClientXY?: IXY) {
    const images = files.filter(isImageFile)
    const pageId = this.select.selectPageId
    if (!images.length || !pageId) return

    const center = dropClientXY
      ? this.stageViewport.toSceneXY(dropClientXY)
      : this.stageViewport.sceneMatrix.invertXY(XY.center(this.stageViewport.bound))
    const hitFrame =
      dropClientXY &&
      this.stageEvent
        .hitsAt(dropClientXY)
        .find((elem) => elem.node.variant === 'frame')
    const frameId = hitFrame ? hitFrame.id : ''

    const canUpload =
      !this.localOnly && !!(await this.authAPI.getUser().catch(() => null))
    const prepared = await Promise.allSettled(
      images.map((file) => this.prepareImage(file, canUpload)),
    )
    if (this.disposed || this.select.selectPageId !== pageId) return

    const nodes = prepared.flatMap((image) =>
      image.status === 'fulfilled' ? [image.value] : [],
    )
    if (nodes.length) this.insertImages(nodes, frameId, center)
  }

  private insertImages(nodes: S.Rect[], frameId: ID, center: IXY) {
    const frame = this.yDoc.doc.graphs[frameId]
    const dropFrame =
      frame?.type === 'node' && frame.variant === 'frame' ? frame : undefined
    const parent = dropFrame ?? this.select.getSelectedPage()
    const inverse =
      dropFrame && this.docHelper.getWorldRenderMatrix(dropFrame).invert()

    this.yDoc.transact(() => {
      nodes.forEach((node, index) => {
        const offset = index * 24
        const matrix = Matrix.identity().translate(
          center.x + offset - node.width / 2,
          center.y + offset - node.height / 2,
        )
        if (inverse) matrix.prepend(inverse)
        node.matrix = matrix.plain()
        node.parentId = parent.id
        this.docMutator.addNodes([node])
        this.docMutator.insertChildAt(parent, node)
      })
    })
    this.select.replaceSelection(
      Object.fromEntries(nodes.map((node) => [node.id, true])),
    )
    this.undo.track('all', t('insert image'))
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

    if (file.size <= 512 * 1024 && file.type !== 'image/svg+xml')
      return this.uploader.readAs(file, 'DataURL')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')?.drawImage(image, 0, 0, width, height)
    return canvas.toDataURL('image/webp', 0.85)
  }
}
