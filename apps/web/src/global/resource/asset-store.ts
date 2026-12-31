import { Service } from '@gitborlando/di-service'
import { action, makeObservable, observable } from 'mobx'
import { AssetRef, type StorageAPI } from 'src/global/api/storage'

type LocalAsset = {
  assetId: string
  blob: Blob
  mimeType: string
  size: number
  fileId?: string
  // IndexedDB cannot index booleans. Only pending records carry this index key.
  pendingFileId?: string
  uploadedFileId?: string
  createdAt: number
}

type AssetUploader = Pick<StorageAPI, 'uploadAsset'>

export class AssetStore extends Service {
  @observable private pending = new Map<string, Set<string>>()
  @observable private failed = new Map<string, Set<string>>()
  private database?: Promise<IDBDatabase>
  private readonly urls = new Map<string, string>()
  private readonly uploads = new Map<string, Promise<void>>()
  private disposed = false

  constructor() {
    super()
    makeObservable(this)
  }

  uploadState(fileId: string) {
    return {
      pending: this.pending.get(fileId)?.size ?? 0,
      failed: !!this.failed.get(fileId)?.size,
    }
  }

  @action private track(fileId: string, assetId: string, failed = false) {
    const records = failed ? this.failed : this.pending
    if (!records.has(fileId)) records.set(fileId, new Set())

    records.get(fileId)!.add(assetId)
  }

  @action private complete(fileId: string, assetId: string) {
    this.pending.get(fileId)?.delete(assetId)
    this.failed.get(fileId)?.delete(assetId)
  }

  async putLocal(
    blob: Blob,
    {
      assetId = crypto.randomUUID(),
      fileId,
      persist = true,
    }: { assetId?: string; fileId?: string; persist?: boolean } = {},
  ) {
    const ref = AssetRef.format(assetId)
    const asset: LocalAsset = {
      assetId,
      blob,
      mimeType: blob.type,
      size: blob.size,
      fileId,
      pendingFileId: fileId,
      createdAt: Date.now(),
    }

    if (persist) await this.transaction('readwrite', (assets) => assets.add(asset))
    if (persist && fileId) this.track(fileId, assetId)

    this.cacheUrl(asset)
    return ref
  }

  resolveLocalUrl(assetId: string) {
    return this.urls.get(assetId)
  }

  async hydrateLocalUrl(assetId: string) {
    const cached = this.resolveLocalUrl(assetId)
    if (cached) return cached

    const asset = await this.get(assetId)
    if (asset) return this.cacheUrl(asset)
  }

  async flushPending(fileId: string, storageAPI: AssetUploader) {
    const keys = await this.transaction('readonly', (assets) =>
      assets.index('pendingFileId').getAllKeys(fileId),
    )

    await Promise.all(
      keys.map((key) => this.upload(String(key), fileId, storageAPI)),
    )
  }

  async promoteAssets(
    assetIds: Iterable<string>,
    cloudFileId: string,
    storageAPI: AssetUploader,
  ) {
    await Promise.all(
      Array.from(assetIds, (assetId) =>
        this.upload(assetId, cloudFileId, storageAPI),
      ),
    )
  }

  async deleteByFile(fileId: string) {
    const deleted = await this.transaction('readwrite', (assets) => {
      const keys = assets.index('fileId').getAllKeys(fileId)
      keys.onsuccess = () => keys.result.forEach((key) => assets.delete(key))
      return keys
    })

    for (const key of deleted) {
      const assetId = String(key)
      const url = this.urls.get(assetId)
      if (url) URL.revokeObjectURL(url)

      this.urls.delete(assetId)
      this.complete(fileId, assetId)
    }
  }

  override dispose() {
    this.disposed = true
    for (const url of this.urls.values()) URL.revokeObjectURL(url)
    this.urls.clear()
    void this.database?.then(
      (database) => database.close(),
      () => {},
    )
    this.database = undefined
    super.dispose()
  }

  private cacheUrl({ assetId, blob }: LocalAsset) {
    if (this.disposed) return
    const cached = this.resolveLocalUrl(assetId)
    if (cached) return cached

    const url = URL.createObjectURL(blob)
    this.urls.set(assetId, url)
    return url
  }

  private upload(assetId: string, fileId: string, storageAPI: AssetUploader) {
    const key = `${fileId}:${assetId}`
    const existing = this.uploads.get(key)
    if (existing) return existing

    this.track(fileId, assetId)
    const upload = this.uploadPending(assetId, fileId, storageAPI)
      .then(() => this.complete(fileId, assetId))
      .catch((error) => {
        if (this.pending.get(fileId)?.has(assetId)) this.track(fileId, assetId, true)
        throw error
      })
      .finally(() => this.uploads.delete(key))

    this.uploads.set(key, upload)
    return upload
  }

  private async uploadPending(
    assetId: string,
    fileId: string,
    storageAPI: AssetUploader,
  ) {
    const asset = await this.get(assetId)
    if (!asset) return
    if (asset.uploadedFileId === fileId) return

    if (asset.pendingFileId !== fileId) {
      asset.pendingFileId = fileId
      await this.transaction('readwrite', (assets) => assets.put(asset))
    }

    await storageAPI.uploadAsset(fileId, asset.blob, { kind: 'image', assetId })
    await this.transaction('readwrite', (assets) => {
      const current = assets.get(assetId)
      current.onsuccess = () => {
        const record: LocalAsset | undefined = current.result
        if (record?.pendingFileId !== fileId) return

        record.uploadedFileId = fileId
        delete record.pendingFileId
        assets.put(record)
      }
      return current
    })
  }

  private get(assetId: string): Promise<LocalAsset | undefined> {
    return this.transaction('readonly', (assets) => assets.get(assetId))
  }

  private async transaction<Result>(
    mode: IDBTransactionMode,
    run: (assets: IDBObjectStore) => IDBRequest<Result>,
  ) {
    if (this.disposed) throw new Error('AssetStore disposed')

    const database = await this.open()
    return new Promise<Result>((resolve, reject) => {
      const transaction = database.transaction('assets', mode)
      transaction.onabort = () => reject(transaction.error)
      const request = run(transaction.objectStore('assets'))
      transaction.oncomplete = () => resolve(request.result)
    })
  }

  private open() {
    return (this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('sigma-assets', 2)
      request.onupgradeneeded = ({ oldVersion }) => {
        if (!oldVersion) {
          const assets = request.result.createObjectStore('assets', {
            keyPath: 'assetId',
          })
          assets.createIndex('pendingFileId', 'pendingFileId')
        }

        request.transaction!.objectStore('assets').createIndex('fileId', 'fileId')
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }).catch((error) => {
      this.database = undefined
      throw error
    }))
  }
}
