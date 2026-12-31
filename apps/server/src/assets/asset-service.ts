import { randomUUID } from 'node:crypto'
import { and, eq, lte } from 'drizzle-orm'
import { z } from 'zod'
import type { ObjectStorage, UploadTicket } from '#server/assets/storage'
import type { Actor } from '#server/auth/index'
import type { Database } from '#server/db/client'
import { assets, files } from '#server/db/schema/index'
import type { FileAccess } from '#server/files/file-access'
import { HttpError } from '#server/shared/errors'

const extensions = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}
const thumbnailTypes = z.enum(['image/webp', 'image/jpeg', 'image/png'])
const assetId = z.string().uuid().optional()
const size = z.number().int().positive()
export const createAssetBody = z.discriminatedUnion('kind', [
  z
    .object({
      assetId,
      kind: z.literal('image'),
      mimeType: thumbnailTypes.or(z.enum(['image/gif', 'image/avif'])),
      size: size.max(15 * 1024 * 1024),
    })
    .strict(),
  z
    .object({
      assetId,
      kind: z.literal('thumbnail'),
      mimeType: thumbnailTypes,
      size: size.max(2 * 1024 * 1024),
      coverSeq: z.number().int().nonnegative().max(2147483647).optional(),
    })
    .strict(),
])

type AssetRegistration =
  | { status: 'ready'; assetId: string }
  | ({ status: 'pending' } & UploadTicket)

export class AssetService {
  private readonly db: Database
  private readonly access: FileAccess
  private readonly storage: ObjectStorage

  constructor(db: Database, access: FileAccess, storage: ObjectStorage) {
    this.db = db
    this.access = access
    this.storage = storage
  }

  async create(
    actor: Actor | null,
    fileId: string,
    input: z.infer<typeof createAssetBody>,
  ): Promise<AssetRegistration> {
    const { file } = await this.access.requireEdit(actor, fileId)
    const id = input.assetId?.toLowerCase() ?? randomUUID()
    const { kind, mimeType, size } = input
    const prefix = kind === 'thumbnail' ? 'thumbnails' : 'assets'
    let objectKey = `${prefix}/${file.id}/${id}.${extensions[mimeType]}`
    const [created] = await this.db
      .insert(assets)
      .values({
        id,
        fileId: file.id,
        ownerId: actor?.id ?? file.ownerId,
        kind,
        mimeType,
        size,
        objectKey,
        coverSeq: input.kind === 'thumbnail' ? input.coverSeq : 0,
      })
      .onConflictDoNothing()
      .returning({ id: assets.id })
    if (!created) {
      const asset = await this.find(id)
      if (
        !input.assetId ||
        asset.fileId !== file.id ||
        asset.kind !== kind ||
        asset.mimeType !== mimeType ||
        asset.size !== size
      ) {
        throw new HttpError(409, 'ASSET_EXISTS', 'Asset ID already exists')
      }
      if (asset.status === 'ready') return { status: 'ready', assetId: id }
      objectKey = asset.objectKey
    }

    const ticket = await this.storage.createUpload(id, objectKey, mimeType, size)
    return { status: 'pending', ...ticket }
  }

  private async find(id: string) {
    const [asset] = await this.db.select().from(assets).where(eq(assets.id, id))
    if (!asset) throw new HttpError(404, 'ASSET_NOT_FOUND', 'Asset not found')
    return asset
  }

  async upload(actor: Actor | null, id: string, body: Request['body']) {
    if (!this.storage.putLocal)
      throw new HttpError(404, 'UPLOAD_DISABLED', 'Local upload disabled')
    const asset = await this.find(id)
    await this.access.requireEdit(actor, asset.fileId)
    if (asset.status !== 'pending')
      throw new HttpError(409, 'ASSET_READY', 'Asset already complete')

    const bytes = new Uint8Array(asset.size)
    let offset = 0
    await body?.pipeTo(
      new WritableStream({
        write(chunk) {
          if (offset + chunk.length > asset.size)
            throw new HttpError(
              413,
              'ASSET_TOO_LARGE',
              'Upload exceeds declared size',
            )
          bytes.set(chunk, offset)
          offset += chunk.length
        },
      }),
    )
    if (offset !== asset.size)
      throw new HttpError(400, 'SIZE_MISMATCH', 'Upload size mismatch')
    await this.storage.putLocal(asset.objectKey, bytes)
  }

  async complete(actor: Actor | null, id: string) {
    const asset = await this.find(id)
    await this.access.requireEdit(actor, asset.fileId)
    if ((await this.storage.size(asset.objectKey)) !== asset.size)
      throw new HttpError(400, 'SIZE_MISMATCH', 'Upload missing or size mismatch')

    await this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(assets)
        .set({ status: 'ready' })
        .where(and(eq(assets.id, id), eq(assets.status, 'pending')))
        .returning({ id: assets.id })
      if (!updated || asset.kind !== 'thumbnail') return
      await tx
        .update(files)
        .set({ coverAssetId: id, coverSeq: asset.coverSeq })
        .where(and(eq(files.id, asset.fileId), lte(files.coverSeq, asset.coverSeq)))
    })
    return { assetId: asset.id, status: 'ready' as const }
  }

  async content(actor: Actor | null, id: string) {
    const asset = await this.find(id)
    await this.access.requireRead(actor, asset.fileId)
    if (asset.status !== 'ready')
      throw new HttpError(404, 'ASSET_NOT_READY', 'Asset not ready')
    return {
      body: await this.storage.read(asset.objectKey),
      mimeType: asset.mimeType,
    }
  }
}
