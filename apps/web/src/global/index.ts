import {
  ServiceContainer,
  type Provider,
  type ServiceInstances,
} from '@gitborlando/di-service'
import { AuthAPI } from 'src/global/api/auth'
import { CollabAPI } from 'src/global/api/collab'
import { FileAPI } from 'src/global/api/file'
import { StorageAPI } from 'src/global/api/storage'
import { DocCreator } from 'src/editor/doc/creator'
import { TemplatePreview } from 'src/editor/io/template-preview'
import { FileAction } from 'src/global/file'
import { AssetStore } from 'src/global/resource/asset-store'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { ImageMgr } from 'src/global/resource/image-mgr'
import { Uploader } from 'src/global/resource/uploader'

const globalServices = {
  authAPI: AuthAPI,
  collabAPI: CollabAPI,
  fileAPI: FileAPI,
  storageAPI: StorageAPI,
  assetStore: AssetStore,
  docCreator: DocCreator,
  uploader: Uploader,
  imageMgr: ImageMgr,
  fileAction: FileAction,
  thumbnailStore: ThumbnailStore,
  templatePreview: TemplatePreview,
}

export type GlobalServices = ServiceInstances<typeof globalServices>
export type GlobalServiceId = keyof GlobalServices

export class Global extends ServiceContainer<typeof globalServices> {
  constructor(providers?: readonly Provider<unknown>[]) {
    super(globalServices, { providers })
  }
}
