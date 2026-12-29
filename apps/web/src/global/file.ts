import autoBind from 'auto-bind'
import * as Y from 'yjs'
import { Service, inject } from '@gitborlando/di-service'
import { FileAPI } from '@sigma/api'
import { DocCreator } from 'src/editor/doc/creator'
import { mock_doc } from 'src/editor/doc/mock'
import { YDocCodec } from 'src/editor/y-adapter/y-doc-codec'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { IndexeddbPersistence } from 'y-indexeddb'

export class FileAction extends Service {
  constructor(
    private readonly docCreator = inject(DocCreator),
    private readonly fileAPI = inject(FileAPI),
    private readonly thumbnailStore = inject(ThumbnailStore),
  ) {
    super()
    autoBind(this)
  }

  async newFile(isMock: boolean) {
    const doc = isMock ? mock_doc(this.docCreator) : this.docCreator.doc()
    const id = crypto.randomUUID()
    const update = YDocCodec.encode(doc)
    await this.fileAPI.createFile(id, update)
  }

  async deleteFile(id: string) {
    await this.fileAPI.deleteFile(id)
    await this.thumbnailStore.delete(id)
    await new IndexeddbPersistence(id, new Y.Doc()).clearData()
  }
}
