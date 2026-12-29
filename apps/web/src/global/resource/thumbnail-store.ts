import { observable, runInAction } from 'mobx'
import { Service } from '@gitborlando/di-service'

export class ThumbnailStore extends Service {
  readonly previews = observable.map<string, string | undefined>()
  private database?: Promise<IDBDatabase>

  async get(fileId: string) {
    if (this.previews.has(fileId)) return this.previews.get(fileId)

    try {
      const database = await this.open()
      const preview = await new Promise<string | undefined>((resolve, reject) => {
        const request = database
          .transaction('covers')
          .objectStore('covers')
          .get(fileId)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      if (!this.previews.has(fileId))
        runInAction(() => this.previews.set(fileId, preview))
      return this.previews.get(fileId)
    } catch {
      return this.previews.get(fileId)
    }
  }

  async set(fileId: string, preview: string) {
    runInAction(() => this.previews.set(fileId, preview))
    await this.write((covers) => covers.put(preview, fileId))
  }

  async delete(fileId: string) {
    runInAction(() => this.previews.set(fileId, undefined))
    await this.write((covers) => covers.delete(fileId))
  }

  override dispose() {
    void this.database?.then((database) => database.close()).catch(() => {})
    this.database = undefined
    runInAction(() => this.previews.clear())
    super.dispose()
  }

  private open() {
    return (this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('sigma-thumbnails', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('covers')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }).catch((error) => {
      this.database = undefined
      throw error
    }))
  }

  private async write(update: (covers: IDBObjectStore) => void) {
    try {
      const database = await this.open()
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('covers', 'readwrite')
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
        update(transaction.objectStore('covers'))
      })
    } catch {
      // The in-memory cover remains usable when IndexedDB is unavailable.
    }
  }
}
