import { Service, inject } from '@gitborlando/di-service'
import { YPlain } from '@gitborlando/y-plain'
import { FileAPI } from '@sigma/api'
import { DocCreator } from 'src/editor/doc/creator'
import { mock_doc } from 'src/editor/doc/mock'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { Try } from 'src/shared/export'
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
    const yDoc = new Y.Doc()

    new YPlain(yDoc.getMap('doc'), doc)

    const id = crypto.randomUUID()
    const update = Y.encodeStateAsUpdate(yDoc)

    await Try(
      () => this.fileAPI.createFile(id, update),
      Try.throwError,
      () => yDoc.destroy(),
    )
  }

  async deleteFile(id: string) {
    await this.fileAPI.deleteFile(id)
    await this.thumbnailStore.delete(id)
    await new IndexeddbPersistence(id, new Y.Doc()).clearData()
  }
}
