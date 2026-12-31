import { Service } from '@gitborlando/di-service'
import { AssetRef, type StorageAPI } from 'src/global/api/storage'

type LocalAsset = {
  assetId: string
  blob: Blob
  mimeType: string
  size: number
  fileId?: string
  // IndexedDB cannot index booleans. Only pending records carry this index key.
  pendingFileId?: string
  uploaded: boolean
  createdAt: number
}

type AssetUploader = Pick<StorageAPI, 'uploadAsset'>

export class AssetStore extends Service {
  private database?: Promise<IDBDatabase>
  private readonly urls = new Map<string, string>()
  private readonly uploads = new Map<string, Promise<void>>()
  private disposed = false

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
      uploaded: false,
      createdAt: Date.now(),
    }

    if (persist) await this.transaction('readwrite', (assets) => assets.add(asset))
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
      keys.map((key) => this.upload(String(key), fileId, storageAPI, false)),
    )
  }

  async promoteAssets(
    assetIds: Iterable<string>,
    cloudFileId: string,
    storageAPI: AssetUploader,
  ) {
    await Promise.all(
      Array.from(assetIds, (assetId) =>
        this.upload(assetId, cloudFileId, storageAPI, true),
      ),
    )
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

  private upload(
    assetId: string,
    fileId: string,
    storageAPI: AssetUploader,
    promote: boolean,
  ) {
    const key = `${fileId}:${assetId}`
    const existing = this.uploads.get(key)
    if (existing) return existing

    const upload = this.uploadPending(assetId, fileId, storageAPI, promote).finally(
      () => this.uploads.delete(key),
    )
    this.uploads.set(key, upload)
    return upload
  }

  private async uploadPending(
    assetId: string,
    fileId: string,
    storageAPI: AssetUploader,
    promote: boolean,
  ) {
    const asset = await this.get(assetId)
    if (!asset) return
    if (asset.fileId !== fileId) {
      if (!promote) return
      asset.fileId = fileId
      asset.pendingFileId = fileId
      asset.uploaded = false
      await this.transaction('readwrite', (assets) => assets.put(asset))
    }
    if (asset.uploaded) return

    await storageAPI.uploadAsset(fileId, asset.blob, { kind: 'image', assetId })
    asset.uploaded = true
    delete asset.pendingFileId
    await this.transaction('readwrite', (assets) => assets.put(asset))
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
      const request = indexedDB.open('sigma-assets', 1)
      request.onupgradeneeded = () => {
        const assets = request.result.createObjectStore('assets', {
          keyPath: 'assetId',
        })
        assets.createIndex('pendingFileId', 'pendingFileId')
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }).catch((error) => {
      this.database = undefined
      throw error
    }))
  }
}
