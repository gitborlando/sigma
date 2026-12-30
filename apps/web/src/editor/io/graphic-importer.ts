import { Service, inject } from '@gitborlando/di-service'
import { AuthAPI, StorageAPI } from '@sigma/api'
import { nanoid } from 'nanoid'
import { DocCreator } from 'src/editor/doc/creator'
import { GraphicAsset } from 'src/editor/io/graphic-asset'
import { SvgDocument } from 'src/editor/io/svg/svg-document'
import { SvgImporter } from 'src/editor/io/svg/svg-importer'
import type { ImportedGraphic } from 'src/editor/io/types'
import { Uploader } from 'src/global/resource/uploader'

export class GraphicImporter extends Service {
  constructor(
    private readonly authAPI = inject(AuthAPI),
    private readonly storageAPI = inject(StorageAPI),
    private readonly uploader = inject(Uploader),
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
    const canUpload =
      options.allowUpload &&
      images.some((file) => !GraphicAsset.isSvgFile(file)) &&
      !!(await this.authAPI.getUser().catch(() => null))
    const prepared = await Promise.allSettled(
      images.map((file) => this.prepareGraphic(file, canUpload)),
    )
    return prepared.flatMap((graphic) =>
      graphic.status === 'fulfilled' && graphic.value ? [graphic.value] : [],
    )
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

  private async prepareGraphic(
    file: File,
    canUpload: boolean,
  ): Promise<ImportedGraphic | undefined> {
    if (GraphicAsset.isSvgFile(file))
      return this.svgImporter.parse(await file.text(), file.name || 'SVG')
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
    const ratio = GraphicAsset.fitImportScale(naturalWidth, naturalHeight)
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
