import autoBind from 'auto-bind'
import { AuthAPI } from 'src/global/api/auth'
import { Service, inject } from '@gitborlando/di-service'
import { FileAPI } from 'src/global/api/file'
import { DocCreator } from 'src/editor/doc/creator'
import { mock_doc } from 'src/editor/doc/mock'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { clearDocument } from 'y-indexeddb'

export class FileAction extends Service {
  constructor(
    private readonly docCreator = inject(DocCreator),
    private readonly fileAPI = inject(FileAPI),
    private readonly authAPI = inject(AuthAPI),
    private readonly thumbnailStore = inject(ThumbnailStore),
  ) {
    super()
    autoBind(this)
  }

  async newFile(isMock: boolean) {
    const doc = isMock ? mock_doc(this.docCreator) : this.docCreator.doc()
    return this.fileAPI.createFile({ id: crypto.randomUUID(), json: doc })
  }

  async deleteFile(id: string) {
    const account = this.authAPI.getCachedUser()?.id ?? 'guest'
    await this.fileAPI.deleteFile(id)
    await this.thumbnailStore.delete(id)
    await clearDocument(`cloud:${account}:${id}`)
  }
}
