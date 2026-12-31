import { inject, Service } from '@gitborlando/di-service'
import type { InferRequestType } from 'hono/client'
import { api, apiFetch } from 'src/global/api/client'
import { AssetStore } from 'src/global/resource/asset-store'
import { z } from 'zod'

const assets = api.files[':id'].assets
type Registration = InferRequestType<typeof assets.$post>['json']
type UploadOptions = {
  kind: Registration['kind']
  assetId?: string
  coverSeq?: number
}

export class AssetRef {
  private static readonly uuid = z.string().uuid()

  static format(assetId: string) {
    return `asset:${assetId}`
  }

  static parse(ref: string) {
    if (!ref.startsWith('asset:')) return

    return this.uuid.safeParse(ref.slice(6)).data
  }
}

export class StorageAPI extends Service {
  constructor(private readonly store = inject(AssetStore)) {
    super()
  }

  getUrl(ref: string) {
    const id = AssetRef.parse(ref)
    if (!id) return ref

    return this.store.resolveLocalUrl(id) ?? `/api/assets/${id}/content`
  }

  async uploadAsset(fileId: string, blob: Blob, options: UploadOptions) {
    const json = { ...options, mimeType: blob.type, size: blob.size } as Registration
    const response = await assets.$post({ param: { id: fileId }, json })
    const ticket = await response.json()
    if (ticket.status === 'ready') return ticket

    const { assetId, uploadMethod, uploadUrl, uploadHeaders } = ticket
    const sameOrigin = new URL(uploadUrl, location.origin).origin === location.origin

    await apiFetch(uploadUrl, {
      method: uploadMethod,
      headers: uploadHeaders,
      credentials: sameOrigin ? 'same-origin' : 'omit',
      body: blob,
    })

    const complete = await api.assets[':id'].complete.$post({
      param: { id: assetId },
    })
    return complete.json()
  }
}
