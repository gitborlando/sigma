import autoBind from 'auto-bind'
import { t } from 'src/shared/i18n'
import { Service, inject } from '@gitborlando/di-service'
import { AABB } from '@gitborlando/geo'
import { createTraverser } from '@gitborlando/toolkit/traverser'
import { getSet } from '@gitborlando/utils'
import { StorageAPI } from '@sigma/api'
import { Matrix } from 'src/editor/geometry'
import { SvgSerializer } from 'src/editor/io/svg/svg-serializer'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { Elem } from 'src/editor/render/elem/elem'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { ImageMgr } from 'src/global/resource/image-mgr'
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
    const roots = await this.prepareImages(scene.roots)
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

  async captureThumbnailDataUrl(maxWidth = 600, maxHeight = 360) {
    const background = this.pageBackground()
    const source = await this.renderToCanvas(1, { wholePage: true })
    if (!source.width || !source.height)
      throw new Error('Thumbnail canvas unavailable')

    const preview = this.containCanvas(source, maxWidth, maxHeight, background)
    const webp = preview.toDataURL('image/webp', 0.85)
    return webp.startsWith('data:image/webp')
      ? webp
      : preview.toDataURL('image/jpeg', 0.85)
  }

  async saveThumbnail(fileId: string) {
    const generation = ++this.thumbnailGeneration
    try {
      const preview = await this.captureThumbnailDataUrl()
      if (generation === this.thumbnailGeneration)
        await this.thumbnailStore.set(fileId, preview)
    } catch {
      // A failed preview (e.g. an unavailable image) must not block saving.
    }
  }

  async renderToCanvas(scale: 1 | 2 = 1, { wholePage = false } = {}) {
    const { roots, bounds, background } = this.prepareScene(wholePage)
    const readyRoots = await this.prepareImages(roots)
    const canvas = document.createElement('canvas')
    canvas.width = bounds.width * scale
    canvas.height = bounds.height * scale
    const ctx = canvas.getContext('2d')!
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }

    ctx.scale(scale, scale)
    ctx.translate(-bounds.x, -bounds.y)
    readyRoots.forEach((root) => this.drawBranch(root, ctx, scale))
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
    const imageUrls = new Map<string, Promise<string>>()
    const prepareFill = async (fill: S.Fill): Promise<S.Fill> => {
      if (fill.type !== 'image' || !fill.visible) return fill

      const url = this.imageUrl(fill)
      const embeddedUrl = getSet(imageUrls, url, () => this.embedImage(url))
      return { ...fill, url: await embeddedUrl }
    }

    const copy = async (source: Elem, root: boolean): Promise<Elem> => {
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
            .map((child) => copy(child, false)),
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

    const scene = new Elem({ collectDirty: () => {} })
    const branches = await Promise.all(roots.map((root) => copy(root, true)))
    branches.forEach((branch) => scene.addChild(branch))
    return branches
  }

  private imageUrl(fill: S.FillImage) {
    return fill.url ? this.storageAPI.getUrl(fill.url) : DEFAULT_FILL_IMAGE
  }

  private async embedImage(url: string) {
    const embedded = url.startsWith('data:') ? url : await this.fetchImage(url)
    await this.imageMgr.getImageAsync(embedded)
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

  private containCanvas(
    source: HTMLCanvasElement,
    width: number,
    height: number,
    background: string,
  ) {
    const preview = document.createElement('canvas')
    preview.width = width
    preview.height = height
    const ctx = preview.getContext('2d')!
    const scale = Math.min(width / source.width, height / source.height)
    const scaledWidth = source.width * scale
    const scaledHeight = source.height * scale

    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(
      source,
      (width - scaledWidth) / 2,
      (height - scaledHeight) / 2,
      scaledWidth,
      scaledHeight,
    )
    return preview
  }
}
