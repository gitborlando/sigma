import { Service, inject } from '@gitborlando/di-service'
import { DocCreator } from 'src/editor/doc/creator'
import { GraphicAsset } from 'src/editor/io/graphic-asset'
import { SvgDocument } from 'src/editor/io/svg/svg-document'
import { SvgImporter } from 'src/editor/io/svg/svg-importer'
import type { ImportedGraphic } from 'src/editor/io/types'
import { Session } from 'src/editor/session'
import { StorageAPI } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'

type ImageStorage = { fileId?: string; persist: boolean }
const imageLimit = 15 * 1024 * 1024
const uploadTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
] as const

export class GraphicImporter extends Service {
  constructor(
    private readonly session = inject(Session),
    private readonly assetStore = inject(AssetStore),
    private readonly storageAPI = inject(StorageAPI),
    private readonly docCreator = inject(DocCreator),
    private readonly svgImporter = inject(SvgImporter),
  ) {
    super()
  }

  async prepareFiles(
    files: File[],
    options: { allowUpload: boolean },
  ): Promise<ImportedGraphic[]> {
    const images = files.filter(GraphicAsset.isImageFile)
    const storage = this.imageStorage
    const prepared = await Promise.allSettled(
      images.map((file) => this.prepareGraphic(file, storage)),
    )
    const graphics = prepared.flatMap((graphic) =>
      graphic.status === 'fulfilled' && graphic.value ? [graphic.value] : [],
    )
    const rejected = prepared.find((graphic) => graphic.status === 'rejected')
    if (!graphics.length && rejected?.reason instanceof RangeError)
      throw rejected.reason

    if (options.allowUpload && images.some((file) => !GraphicAsset.isSvgFile(file)))
      this.flushImages(storage.fileId)

    return graphics
  }

  prepareClipboardMarkup(
    clipboard: DataTransfer | null,
  ): ImportedGraphic | undefined {
    if (!clipboard) return

    const markup =
      SvgDocument.extractMarkup(clipboard.getData('image/svg+xml')) ??
      SvgDocument.extractMarkup(clipboard.getData('text/plain'))
    if (markup) return this.svgImporter.parse(markup, 'SVG')
  }

  private get imageStorage(): ImageStorage {
    const { mode, sessionId } = this.session
    return {
      fileId: mode === 'cloud' ? sessionId : undefined,
      persist: mode !== 'ephemeral',
    }
  }

  private async prepareGraphic(
    file: File,
    storage: ImageStorage,
  ): Promise<ImportedGraphic | undefined> {
    if (GraphicAsset.isSvgFile(file))
      return this.svgImporter.parse(await file.text(), file.name || 'SVG')
    return { root: await this.prepareImage(file, storage), children: [] }
  }

  private async decodeImage(file: File) {
    const image = new Image()
    const url = URL.createObjectURL(file)
    try {
      image.src = url
      await image.decode()
      return image
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  private async uploadableImage(file: File, decoded?: HTMLImageElement) {
    if (file.size <= imageLimit && uploadTypes.some((type) => type === file.type))
      return file

    const image = decoded ?? (await this.decodeImage(file))
    const canvas = document.createElement('canvas')
    for (let scale = 1; scale >= 1 / 16; scale /= 2) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)

      const formats = ['image/webp', 'image/jpeg']
      if (scale === 1 && file.size <= imageLimit) formats.unshift('image/png')
      for (const format of formats) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, format, 0.85),
        )
        if (blob && blob.size <= imageLimit) return blob
      }
    }

    throw new RangeError('Cannot encode image within 15 MiB')
  }

  private async prepareImage(file: File, storage: ImageStorage) {
    const image = await this.decodeImage(file)
    const { naturalWidth, naturalHeight } = image
    const ratio = GraphicAsset.fitImportScale(naturalWidth, naturalHeight)
    const width = Math.max(1, Math.round(naturalWidth * ratio))
    const height = Math.max(1, Math.round(naturalHeight * ratio))
    const blob = await this.uploadableImage(file, image)
    const assetUrl = await this.assetStore.putLocal(blob, storage)
    return this.docCreator.rect({
      name: file.name,
      width,
      height,
      fills: [this.docCreator.fillImage(assetUrl)],
    })
  }

  async storeFillImage(file: File) {
    const storage = this.imageStorage
    const blob = await this.uploadableImage(file)
    const ref = await this.assetStore.putLocal(blob, storage)
    this.flushImages(storage.fileId)
    return ref
  }

  private flushImages(fileId?: string) {
    if (fileId !== this.session.sessionId || !this.session.canUploadAssets) return

    void this.assetStore.flushPending(fileId, this.storageAPI).catch((error) => {
      console.warn('Image upload pending', error)
    })
  }
}
