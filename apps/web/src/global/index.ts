import {
  ServiceContainer,
  type Provider,
  type ServiceInstances,
} from '@gitborlando/di-service'
import { apiServices } from '@sigma/api'
import { TemplatePreview } from 'src/editor/action/template-preview'
import { DocCreator } from 'src/editor/doc/creator'
import { FileAction } from 'src/global/file'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { ImageMgr } from 'src/global/resource/image-mgr'
import { Uploader } from 'src/global/resource/uploader'

const toolServices = {
  docCreator: DocCreator,
  uploader: Uploader,
  imageMgr: ImageMgr,
  fileAction: FileAction,
  thumbnailStore: ThumbnailStore,
  templatePreview: TemplatePreview,
}

const globalServices = { ...apiServices, ...toolServices }

export type GlobalServices = ServiceInstances<typeof globalServices>
export type GlobalServiceId = keyof GlobalServices

export class Global extends ServiceContainer<typeof globalServices> {
  constructor(providers?: readonly Provider<unknown>[]) {
    super(globalServices, { providers })
  }
}
