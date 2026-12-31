import { Service, inject } from '@gitborlando/di-service'
import autoBind from 'auto-bind'
import { AssetRef } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'
import { LRU } from 'tiny-lru'

/**
 * image runtime
 */
export type ImageRT = { width: number; height: number; image: HTMLImageElement }

export class ImageMgr extends Service {
  private readonly imageRTCache = new LRU<ImageRT>(300)
  private readonly pending = new Map<string, Promise<ImageRT | undefined>>()
  private readonly retries = new Map<ReturnType<typeof setTimeout>, () => void>()
  private disposed = false
  private exportImages?: ReadonlyMap<string, ImageRT>

  constructor(private readonly assetStore = inject(AssetStore)) {
    super()
    autoBind(this)
  }

  getImage(key: string) {
    if (!key) return

    return this.exportImages?.get(key) ?? this.imageRTCache.get(key)
  }

  drawWithImages(images: ReadonlyMap<string, ImageRT>, draw: () => void) {
    const previous = this.exportImages
    this.exportImages = images
    try {
      draw()
    } finally {
      this.exportImages = previous
    }
  }

  async getImageAsync(key: string) {
    if (!key) return

    const image = this.getImage(key)
    if (image) return image

    const existing = this.pending.get(key)
    if (existing) return existing

    const task = this.loadImage(key)
      .then((imageRT) => {
        if (imageRT) this.imageRTCache.set(key, imageRT)
        return imageRT
      })
      .finally(() => this.pending.delete(key))
    this.pending.set(key, task)
    return task
  }

  private async loadImage(key: string) {
    const assetId = AssetRef.parse(key)
    if (!assetId) return this.decode(key)

    const local = await this.assetStore
      .hydrateLocalUrl(assetId)
      .catch(() => undefined)
    if (local) {
      const image = await this.decode(local)
      if (image) return image
    }

    const url = `/api/assets/${assetId}/content`
    for (let attempt = 0; attempt <= 4 && !this.disposed; attempt++) {
      const image = await this.decode(url)
      if (image || this.disposed || attempt === 4) return image

      await this.waitForRetry(1000 * 2 ** attempt)
    }
  }

  private waitForRetry(delay: number) {
    return new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.retries.delete(timer)
        resolve()
      }, delay)
      this.retries.set(timer, resolve)
    })
  }

  override dispose() {
    this.disposed = true
    for (const [timer, resume] of this.retries) {
      clearTimeout(timer)
      resume()
    }

    this.retries.clear()
    super.dispose()
  }

  private decode(key: string) {
    const htmlImage = new globalThis.Image()
    return new Promise<ImageRT | undefined>((resolve) => {
      htmlImage.onload = () => {
        const { width, height } = htmlImage
        if (!width || !height) return resolve(undefined)

        resolve({ width, height, image: htmlImage })
      }
      htmlImage.onerror = () => resolve(undefined)
      htmlImage.src = key
    })
  }
}
