import { createEmptyDoc, DocJsonParser, YDocCodec } from '@sigma/doc-core'
import {
  and,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'
import { z } from 'zod'
import { deleteStoredObjects, type ObjectStorage } from '#server/assets/storage'
import type { Actor } from '#server/auth/index'
import type { CollabServer } from '#server/collab/server'
import type { DocumentService } from '#server/documents/document-service'
import type { Database } from '#server/db/client'
import { assets, fileDocuments, files } from '#server/db/schema/index'
import type { FileAccess } from '#server/files/file-access'
import { HttpError } from '#server/shared/errors'

type FileRow = typeof files.$inferSelect
export type FileDto = {
  id: string
  ownerId: string
  name: string
  visibility: 'private' | 'link_view' | 'link_edit'
  coverAssetId: string | null
  coverSeq: number
  docEpoch: number
  createdAt: string
  editedAt: string
  deletedAt: string | null
}

type CreateInput = { id?: string; name?: string; json?: unknown }
type FilePatch = Partial<Pick<FileDto, 'visibility' | 'name'>>
type ListQuery = {
  scope?: 'active' | 'trash'
  q?: string
  cursor?: string
  limit?: number
}

const toDto = (file: FileRow): FileDto => ({
  id: file.id,
  ownerId: file.ownerId,
  name: file.name,
  visibility: file.visibility,
  coverAssetId: file.coverAssetId,
  coverSeq: file.coverSeq,
  docEpoch: file.docEpoch,
  createdAt: file.createdAt.toISOString(),
  editedAt: file.editedAt.toISOString(),
  deletedAt: file.deletedAt?.toISOString() ?? null,
})

const requireActor = (actor: Actor | null) => {
  if (!actor) throw new HttpError(401, 'UNAUTHORIZED', 'Sign in required')
  return actor
}

const cursorSchema = z.tuple([z.string().datetime(), z.string().uuid()])

const decodeCursor = (cursor: string) => {
  const decoded = Buffer.from(cursor, 'base64url').toString().split('|')
  const parsed = cursorSchema.safeParse(decoded)

  if (!parsed.success)
    throw new HttpError(400, 'INVALID_CURSOR', 'Invalid file cursor')

  const [time, id] = parsed.data
  return { time: new Date(time), id }
}

const initialDocument = (
  id: string,
  ownerId: string,
  { name, json }: CreateInput,
) => {
  const parsed = json === undefined ? undefined : DocJsonParser.parse(json)

  if (parsed && !parsed.success) {
    throw new HttpError(400, 'INVALID_DOCUMENT', 'Invalid document', {
      stage: parsed.stage,
      issues: parsed.issues,
    })
  }

  const doc = parsed?.doc ?? createEmptyDoc({ id, name })
  doc.meta.id = id
  doc.meta.userId = ownerId
  doc.meta.name = name ?? doc.meta.name

  return { name: doc.meta.name, snapshot: Buffer.from(YDocCodec.encode(doc)) }
}

const filePage = (rows: FileRow[], limit: number, trash: boolean) => {
  const items = rows.slice(0, limit).map(toDto)
  const last = items.at(-1)
  if (!last || rows.length <= limit) return { items, nextCursor: null }

  const time = trash ? last.deletedAt : last.editedAt
  return {
    items,
    nextCursor: Buffer.from(`${time}|${last.id}`).toString('base64url'),
  }
}

export class FileService {
  private readonly db: Database
  private readonly access: FileAccess
  private readonly storage: ObjectStorage
  private readonly collab: Pick<CollabServer, 'closeFile' | 'evictNonOwners'>
  private readonly documents: Pick<DocumentService, 'rename'>

  constructor(
    db: Database,
    access: FileAccess,
    storage: ObjectStorage,
    collab: CollabServer,
    documents: DocumentService,
  ) {
    this.db = db
    this.access = access
    this.storage = storage
    this.collab = collab
    this.documents = documents
  }

  async list(actor: Actor | null, { scope, q, cursor, limit = 20 }: ListQuery) {
    const owner = requireActor(actor)
    const trash = scope === 'trash'
    const orderTime = trash ? files.deletedAt : files.editedAt
    const after = cursor === undefined ? undefined : decodeCursor(cursor)

    const rows = await this.db
      .select()
      .from(files)
      .where(
        and(
          eq(files.ownerId, owner.id),
          trash ? isNotNull(files.deletedAt) : isNull(files.deletedAt),
          q ? ilike(files.name, `%${q.replace(/[\\%_]/g, '\\$&')}%`) : undefined,
          after &&
            or(
              lt(orderTime, after.time),
              and(eq(orderTime, after.time), lt(files.id, after.id)),
            ),
        ),
      )
      .orderBy(desc(orderTime), desc(files.id))
      .limit(limit + 1)

    return filePage(rows, limit, trash)
  }

  async create(actor: Actor | null, input: CreateInput) {
    const ownerId = requireActor(actor).id
    const id = input.id ?? crypto.randomUUID()
    const { name, snapshot } = initialDocument(id, ownerId, input)

    return this.db.transaction(async (tx) => {
      const [file] = await tx
        .insert(files)
        .values({ id, ownerId, name })
        .onConflictDoNothing()
        .returning()

      if (!file) {
        const [existing] = await tx.select().from(files).where(eq(files.id, id))
        if (existing?.ownerId === ownerId) return { file: toDto(existing) }
        throw new HttpError(409, 'FILE_ID_CONFLICT', 'File ID already in use')
      }

      await tx.insert(fileDocuments).values({ fileId: id, snapshot })
      return { file: toDto(file) }
    })
  }

  async get(actor: Actor | null, fileId: string) {
    const { file, role } = await this.access.requireRead(actor, fileId)
    return { file: toDto(file), role }
  }

  async patch(actor: Actor | null, fileId: string, patch: FilePatch) {
    const { file } = await this.access.requireOwner(actor, fileId)
    if (patch.name !== undefined)
      await this.documents.rename(actor, file.id, patch.name)

    if (patch.visibility === undefined) {
      const { file: renamed } = await this.access.requireOwner(actor, file.id)
      return { file: toDto(renamed) }
    }

    const updated = await this.update(file, { visibility: patch.visibility })
    if (file.visibility !== patch.visibility)
      this.collab.evictNonOwners(file.id, file.ownerId)

    return updated
  }

  async softDelete(actor: Actor | null, fileId: string) {
    const { file } = await this.access.requireOwner(actor, fileId)
    await this.update(file, { deletedAt: new Date() })

    this.collab.closeFile(file.id)
    return { ok: true }
  }

  async restore(actor: Actor | null, fileId: string) {
    const { file } = await this.access.requireOwner(actor, fileId, {
      allowDeleted: true,
    })
    if (file.deletedAt === null) return { file: toDto(file) }

    return this.update(file, {
      deletedAt: null,
      docEpoch: sql`${files.docEpoch} + 1`,
    })
  }

  private async update(
    file: FileRow,
    patch:
      | { visibility: FileDto['visibility'] }
      | { deletedAt: Date }
      | { deletedAt: null; docEpoch: SQL },
  ) {
    const [updated] = await this.db
      .update(files)
      .set(patch)
      .where(
        and(
          eq(files.id, file.id),
          eq(files.ownerId, file.ownerId),
          file.deletedAt
            ? eq(files.deletedAt, file.deletedAt)
            : isNull(files.deletedAt),
        ),
      )
      .returning()

    if (!updated)
      throw new HttpError(409, 'FILE_STATE_CHANGED', 'File state changed')

    return { file: toDto(updated) }
  }

  async permanentDelete(actor: Actor | null, fileId: string) {
    const { file } = await this.access.requireOwner(actor, fileId, {
      allowDeleted: true,
    })
    const objectKeys = await this.deleteTrashedFile(file)

    this.collab.closeFile(file.id)
    await deleteStoredObjects(this.storage, objectKeys)
    return { ok: true }
  }

  private deleteTrashedFile(file: FileRow) {
    return this.db.transaction(async (tx) => {
      const condition = and(eq(files.id, file.id), eq(files.ownerId, file.ownerId))
      const [locked] = await tx
        .select({ deletedAt: files.deletedAt })
        .from(files)
        .where(condition)
        .for('update')

      if (!locked) throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found')
      if (locked.deletedAt === null)
        throw new HttpError(409, 'FILE_STATE_CHANGED', 'File state changed')

      const keys = await tx
        .select({ objectKey: assets.objectKey })
        .from(assets)
        .where(eq(assets.fileId, file.id))

      await tx.delete(files).where(condition)
      return keys.map(({ objectKey }) => objectKey)
    })
  }
}
