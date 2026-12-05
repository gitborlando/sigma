import { Service } from '@gitborlando/di-service'
import autoBind from 'auto-bind'
import { LRU } from 'tiny-lru'

/**
 * image runtime
 */
export type ImageRT = { width: number; height: number; image: HTMLImageElement }

export class ImageMgr extends Service {
  private imageRTCache = new LRU<ImageRT>(300)
  private pending = new Map<string, Promise<ImageRT | undefined>>()

  constructor() {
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

  private loadImage(key: string) {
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
