import { ServiceContainer, ServiceInstances } from '@gitborlando/di-service'
import { apiServices } from '@sigma/api'
import { TemplatePreview } from 'src/editor/doc/template-preview'
import { FileAction } from 'src/global/file'
import { ThumbnailStore } from 'src/global/resource/thumbnail-store'
import { ImageMgr } from './resource/image-mgr'
import { ObjectMgr } from './resource/object-mgr'
import { Uploader } from './resource/uploader'

const toolServices = {
  uploader: Uploader,
  objectMgr: ObjectMgr,
  imageMgr: ImageMgr,
  fileAction: FileAction,
  thumbnailStore: ThumbnailStore,
  templatePreview: TemplatePreview,
}

const globalServices = { ...apiServices, ...toolServices }

export type GlobalServices = ServiceInstances<typeof globalServices>
export type GlobalServiceId = keyof GlobalServices

export class Global extends ServiceContainer<typeof globalServices> {
  protected static instance: Global

  constructor() {
    super(globalServices)
  }

  static getInstance() {
    if (this.instance) return this.instance
    return (this.instance = new this())
  }
}
