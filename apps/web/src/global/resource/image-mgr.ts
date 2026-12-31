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
  private imageRTCache = new LRU<ImageRT>(300)
  private pending = new Map<string, Promise<ImageRT | undefined>>()

  constructor(private readonly assetStore = inject(AssetStore)) {
    super()
    autoBind(this)
  }

  getImage(key: string) {
    if (!key) return
    return this.imageRTCache.get(key)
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
    return this.decode(`/api/assets/${assetId}/content`)
  }

  private decode(key: string) {
    const htmlImage = new globalThis.Image()
    return new Promise<ImageRT | undefined>((resolve) => {
      htmlImage.onload = () => {
        if (htmlImage.width > 0 && htmlImage.height > 0) {
          resolve({
            width: htmlImage.width,
            height: htmlImage.height,
            image: htmlImage,
          })
        } else {
          resolve(undefined)
        }
      }
      htmlImage.onerror = () => resolve(undefined)
      htmlImage.src = key
    })
  }
}
