import { randomUUID } from 'node:crypto'
import { and, eq, ne } from 'drizzle-orm'
import { z } from 'zod'
import {
  deleteStoredObjects,
  type ObjectStorage,
  type UploadTicket,
} from '#server/assets/storage'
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

type AssetInput = z.infer<typeof createAssetBody>
type Asset = typeof assets.$inferSelect
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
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
    input: AssetInput,
  ): Promise<AssetRegistration> {
    const { file } = await this.access.requireEdit(actor, fileId)
    const asset = await this.reserve(file.id, actor?.id ?? file.ownerId, input)
    if (asset.status === 'ready') return { status: 'ready', assetId: asset.id }

    const { id, objectKey, mimeType, size } = asset
    const ticket = await this.storage.createUpload(id, objectKey, mimeType, size)
    return { status: 'pending', ...ticket }
  }

  private async reserve(fileId: string, ownerId: string, input: AssetInput) {
    const id = input.assetId?.toLowerCase() ?? randomUUID()
    const { kind, mimeType, size } = input
    const prefix = kind === 'thumbnail' ? 'thumbnails' : 'assets'
    const objectKey = `${prefix}/${fileId}/${id}.${extensions[mimeType]}`

    const [created] = await this.db
      .insert(assets)
      .values({
        id,
        fileId,
        ownerId,
        kind,
        mimeType,
        size,
        objectKey,
        coverSeq: input.kind === 'thumbnail' ? input.coverSeq : 0,
      })
      .onConflictDoNothing()
      .returning()

    return created ?? this.resumeReservation(id, fileId, input)
  }

  private async resumeReservation(id: string, fileId: string, input: AssetInput) {
    const asset = await this.find(id)
    if (
      !input.assetId ||
      asset.fileId !== fileId ||
      asset.kind !== input.kind ||
      asset.mimeType !== input.mimeType ||
      asset.size !== input.size
    ) {
      throw new HttpError(409, 'ASSET_EXISTS', 'Asset ID already exists')
    }

    return asset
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

    const bytes = await this.readUpload(body, asset.size)
    await this.storage.putLocal(asset.objectKey, bytes)
  }

  private async readUpload(body: Request['body'], declaredSize: number) {
    const bytes = new Uint8Array(declaredSize)
    let offset = 0

    await body?.pipeTo(
      new WritableStream({
        write: (chunk) => {
          if (offset + chunk.length > declaredSize)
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

    if (offset !== declaredSize)
      throw new HttpError(400, 'SIZE_MISMATCH', 'Upload size mismatch')

    return bytes
  }

  async complete(actor: Actor | null, id: string) {
    const asset = await this.find(id)
    await this.access.requireEdit(actor, asset.fileId)
    if ((await this.storage.size(asset.objectKey)) !== asset.size)
      throw new HttpError(400, 'SIZE_MISMATCH', 'Upload missing or size mismatch')

    if (asset.kind === 'thumbnail') {
      const objectKeys = await this.completeThumbnail(asset)
      await deleteStoredObjects(this.storage, objectKeys)
    } else {
      await this.db
        .update(assets)
        .set({ status: 'ready' })
        .where(and(eq(assets.id, id), eq(assets.status, 'pending')))
    }

    return { assetId: asset.id, status: 'ready' as const }
  }

  private completeThumbnail(asset: Asset) {
    return this.db.transaction(async (tx) => {
      const [file] = await tx
        .select({ coverSeq: files.coverSeq })
        .from(files)
        .where(eq(files.id, asset.fileId))
        .for('update')
      if (!file) throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found')

      const [updated] = await tx
        .update(assets)
        .set({ status: 'ready' })
        .where(and(eq(assets.id, asset.id), eq(assets.status, 'pending')))
        .returning({ id: assets.id })
      if (!updated) return []

      return this.updateCover(tx, asset, file.coverSeq)
    })
  }

  private async updateCover(tx: Transaction, asset: Asset, coverSeq: number) {
    const replacesCover = asset.coverSeq >= coverSeq
    if (replacesCover) {
      await tx
        .update(files)
        .set({ coverAssetId: asset.id, coverSeq: asset.coverSeq })
        .where(eq(files.id, asset.fileId))
    }

    const obsolete = await tx
      .delete(assets)
      .where(
        and(
          eq(assets.fileId, asset.fileId),
          eq(assets.kind, 'thumbnail'),
          eq(assets.status, 'ready'),
          replacesCover ? ne(assets.id, asset.id) : eq(assets.id, asset.id),
        ),
      )
      .returning({ objectKey: assets.objectKey })

    return obsolete.map(({ objectKey }) => objectKey)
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
