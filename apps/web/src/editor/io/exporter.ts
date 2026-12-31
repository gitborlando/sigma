import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { AABB } from '@gitborlando/geo'
import { createTraverser } from '@gitborlando/toolkit/traverser'
import { getSet } from '@gitborlando/utils'
import { Matrix } from 'src/editor/geometry'
import { SvgSerializer } from 'src/editor/io/svg/svg-serializer'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { Elem } from 'src/editor/render/elem/elem'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { AssetRef, StorageAPI } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'
import { ImageMgr, type ImageRT } from 'src/global/resource/image-mgr'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { Uploader } from 'src/global/resource/uploader'
import { DEFAULT_FILL_IMAGE } from 'src/shared/assets'

export class DocExporter extends Service {
  private thumbnailGeneration = 0

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly select = inject(Select),
    private readonly renderTree = inject(RenderTree),
    private readonly elemDrawer = inject(ElemDrawer),
    private readonly imageMgr = inject(ImageMgr),
    private readonly storageAPI = inject(StorageAPI),
    private readonly uploader = inject(Uploader),
    private readonly thumbnailStore = inject(ThumbnailStore),
    private readonly assetStore = inject(AssetStore),
  ) {
    super()
    autoBind(this)
  }

  async exportPng(scale: 1 | 2) {
    const canvas = await this.renderToCanvas(scale)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    )
    if (blob) this.download(blob, 'png', scale === 2 ? '@2x' : '')
  }

  async exportSvg() {
    const scene = this.prepareScene()
    const { roots } = await this.prepareImages(scene.roots)
    const svg = new SvgSerializer({
      ...scene,
      roots,
      textBreaker: this.elemDrawer.textBreaker,
      imageUrl: this.imageUrl,
    }).serialize()
    this.download(new Blob([svg], { type: 'image/svg+xml' }), 'svg')
  }

  exportJson() {
    const json = JSON.stringify(this.yDoc.doc, null, 2)
    this.download(new Blob([json], { type: 'application/json' }), 'json')
  }

  private async captureThumbnail() {
    const canvas = await this.renderToCanvas('thumbnail')
    for (const type of ['image/webp', 'image/jpeg']) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, type, 0.85),
      )
      if (blob?.type === type) return blob
    }
    throw new Error('Thumbnail encoding unavailable')
  }

  async saveThumbnail(fileId: string, coverSeq: number): Promise<void> {
    const generation = ++this.thumbnailGeneration
    const blob = await this.captureThumbnail()
    const preview = await this.uploader.readAs(
      new File([blob], 'thumbnail', { type: blob.type }),
      'DataURL',
    )
    if (generation !== this.thumbnailGeneration) return

    await Promise.all([
      this.thumbnailStore.set(fileId, preview),
      this.storageAPI.uploadAsset(fileId, blob, { kind: 'thumbnail', coverSeq }),
    ])
  }

  async renderToCanvas(output: 1 | 2 | 'thumbnail' = 1) {
    const thumbnail = output === 'thumbnail'
    const { roots, bounds, background } = this.prepareScene(thumbnail)
    const prepared = await this.prepareImages(roots)

    const canvas = document.createElement('canvas')
    canvas.width = thumbnail ? 600 : bounds.width * output
    canvas.height = thumbnail ? 360 : bounds.height * output
    const ctx = canvas.getContext('2d')!
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }

    const scale = thumbnail
      ? Math.min(canvas.width / bounds.width, canvas.height / bounds.height)
      : output
    const x = (canvas.width - bounds.width * scale) / 2 - bounds.x * scale
    const y = (canvas.height - bounds.height * scale) / 2 - bounds.y * scale
    ctx.setTransform(scale, 0, 0, scale, x, y)
    this.imageMgr.drawWithImages(prepared.images, () => {
      prepared.roots.forEach((root) => this.drawBranch(root, ctx, scale))
    })
    return canvas
  }

  private drawBranch(elem: Elem, ctx: CanvasRenderingContext2D, scale: number) {
    if (elem.hidden || !elem.node.visible) return

    ctx.save()
    const path = new Path2D()
    ctx.transform(...Matrix.of(elem.renderMatrix).tuple())
    ctx.save()
    this.elemDrawer.draw(elem, ctx, path, scale)
    ctx.restore()
    if (elem.clip) ctx.clip(path)
    elem.children.forEach((child) => this.drawBranch(child, ctx, scale))
    ctx.restore()
  }

  private prepareScene(wholePage = false) {
    const selected = new Set(wholePage ? [] : this.select.selectIds)
    const roots: Elem[] = []
    createTraverser<Elem>({
      enter: (elem) => {
        if (elem.hidden || !elem.node.visible) return false
        if (selected.size && !selected.has(elem.id)) return

        roots.push(elem)
        return false
      },
    }).traverse(this.renderTree.sceneElems)

    const background = !selected.size ? this.pageBackground() : undefined
    return { roots, bounds: this.getBounds(roots), background }
  }

  private pageBackground() {
    return (
      this.select.getSelectedPage()?.background ||
      getComputedStyle(document.documentElement)
        .getPropertyValue('--bg-subtle')
        .trim()
    )
  }

  private getBounds(roots: Elem[]) {
    const areas: AABB[] = []
    createTraverser<Elem>({
      enter: (elem) => {
        if (elem.hidden || !elem.node.visible) return false
        areas.push(this.elemDrawer.measurePaintRect(elem, 1))
        return !elem.clip
      },
    }).traverse(roots)
    if (!areas.length) return { x: 0, y: 0, width: 1, height: 1 }

    const { minX, minY, maxX, maxY } = AABB.merge(areas)
    const x = Math.floor(minX)
    const y = Math.floor(minY)
    return {
      x,
      y,
      width: Math.max(1, Math.ceil(maxX) - x),
      height: Math.max(1, Math.ceil(maxY) - y),
    }
  }

  private async prepareImages(roots: Elem[]) {
    const images = new Map<string, ImageRT>()
    const imageUrls = new Map<string, Promise<string>>()
    const prepareFill = async (fill: S.Fill): Promise<S.Fill> => {
      if (fill.type !== 'image' || !fill.visible) return fill

      const embeddedUrl = getSet(imageUrls, fill.url, async () => {
        const assetId = AssetRef.parse(fill.url)
        if (assetId)
          await this.assetStore.hydrateLocalUrl(assetId).catch(() => undefined)
        return this.embedImage(this.imageUrl(fill), images)
      })
      return { ...fill, url: await embeddedUrl }
    }

    const scene = new Elem({ collectDirty: () => {} })
    const branches = await Promise.all(
      roots.map((root) => this.copyBranch(root, true, prepareFill)),
    )
    branches.forEach((branch) => scene.addChild(branch))
    return { roots: branches, images }
  }

  private async copyBranch(
    source: Elem,
    root: boolean,
    prepareFill: (fill: S.Fill) => Promise<S.Fill>,
  ): Promise<Elem> {
    const { node } = source
    const elem = new Elem({ collectDirty: () => {} }, node.id)
    elem.clip = source.clip
    const matrix = root ? source.globalMatrix : source.renderMatrix
    elem.node = { ...node, matrix: Matrix.plain(matrix), flip: 0 }

    const [fills, strokeFills, children] = await Promise.all([
      Promise.all(node.fills.map(prepareFill)),
      Promise.all(node.stroke.fills.map(prepareFill)),
      Promise.all(
        source.children
          .filter((child) => !child.hidden && child.node.visible)
          .map((child) => this.copyBranch(child, false, prepareFill)),
      ),
    ])

    elem.node = {
      ...elem.node,
      fills,
      stroke: { ...node.stroke, fills: strokeFills },
    }
    children.forEach((child) => elem.addChild(child))
    return elem
  }

  private imageUrl(fill: S.FillImage) {
    return fill.url ? this.storageAPI.getUrl(fill.url) : DEFAULT_FILL_IMAGE
  }

  private async embedImage(url: string, images: Map<string, ImageRT>) {
    const embedded = url.startsWith('data:') ? url : await this.fetchImage(url)
    const image = await this.imageMgr.getImageAsync(embedded)
    if (!image) throw new Error(t('export image unavailable'))

    images.set(embedded, image)
    return embedded
  }

  private async fetchImage(url: string) {
    const response = await fetch(url)
    if (!response.ok) throw new Error(t('export image unavailable'))

    const blob = await response.blob()
    return this.uploader.readAs(
      new File([blob], 'image', { type: blob.type }),
      'DataURL',
    )
  }

  private download(blob: Blob, extension: string, suffix = '') {
    this.uploader.download(
      `${this.yDoc.doc.meta.name}${suffix}.${extension}`,
      new File([blob], '', { type: blob.type }),
    )
  }
}
