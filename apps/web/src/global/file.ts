import autoBind from 'auto-bind'
import { AuthAPI } from 'src/global/api/auth'
import { Service, inject } from '@gitborlando/di-service'
import { FileAPI } from 'src/global/api/file'
import { DocJsonParser, YDocCodec } from '@sigma/doc-core'
import { AssetRef, StorageAPI } from 'src/global/api/storage'
import { AssetStore } from 'src/global/resource/asset-store'
import { t } from 'src/shared/i18n'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { clearDocument, IndexeddbPersistence } from 'y-indexeddb'

export class FileAction extends Service {
  constructor(
    private readonly fileAPI = inject(FileAPI),
    private readonly authAPI = inject(AuthAPI),
    private readonly thumbnailStore = inject(ThumbnailStore),
    private readonly assetStore = inject(AssetStore),
    private readonly storageAPI = inject(StorageAPI),
  ) {
    super()
    autoBind(this)
  }

  newFile() {
    return this.fileAPI.createFile()
  }

  async importJsonDoc(rawText: string) {
    const parsed = DocJsonParser.parse(JSON.parse(rawText))
    if (!parsed.success) {
      if (parsed.stage === 'integrity') throw new Error(t('invalid graph'))
      throw new Error(
        t('invalid schema', { path: parsed.issues[0].path.join('.') || '$' }),
      )
    }

    const { doc } = parsed
    if (this.authAPI.getCachedUser()) {
      const file = await this.fileAPI.createFile({ json: doc })
      return { mode: 'cloud', id: file.id } as const
    }

    return this.createLocalDraft(doc)
  }

  private async createLocalDraft(doc: S.Doc) {
    const id = crypto.randomUUID()
    const { yDoc } = YDocCodec.create(doc)
    const persistence = new IndexeddbPersistence(`draft:file:${id}`, yDoc)
    try {
      await persistence.whenSynced
      return { mode: 'draft', id } as const
    } finally {
      await persistence.destroy()
      yDoc.destroy()
    }
  }

  async promoteDraftToCloud(doc: S.Doc, targetFileId: string) {
    const assetIds = new Set<string>()
    for (const graph of Object.values(doc.graphs)) {
      if (graph.type === 'page') continue

      for (const fill of [...graph.fills, ...graph.stroke.fills]) {
        if (fill.type !== 'image') continue

        const id = AssetRef.parse(fill.url)
        if (id) assetIds.add(id)
      }
    }

    const created = await this.fileAPI.createFile({ id: targetFileId, json: doc })
    await this.assetStore.promoteAssets(assetIds, created.id, this.storageAPI)
    return created
  }

  deleteFile(id: string) {
    return this.fileAPI.deleteFile(id)
  }

  restoreFile(id: string) {
    return this.fileAPI.restoreFile(id)
  }

  async permanentDeleteFile(id: string, docEpoch: number) {
    const account = this.authAPI.getCachedUser()?.id ?? 'guest'

    await this.fileAPI.permanentDeleteFile(id)
    await Promise.all([
      this.thumbnailStore.delete(id),
      this.assetStore.deleteByFile(id),
      clearDocument(`cloud:${account}:${id}:v${docEpoch}`),
    ])
  }
}
