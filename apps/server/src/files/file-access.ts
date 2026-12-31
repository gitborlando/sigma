import { eq } from 'drizzle-orm'
import type { Actor } from '#server/auth/index'
import type { Database } from '#server/db/client'
import { files } from '#server/db/schema/index'
import { HttpError } from '#server/shared/errors'

export type FileRole = 'owner' | 'editor' | 'viewer'

export class FileAccess {
  private readonly db: Database

  constructor(db: Database) {
    this.db = db
  }

  requireRead(actor: Actor | null, fileId: string) {
    return this.authorize(actor, fileId, 'viewer')
  }

  requireEdit(actor: Actor | null, fileId: string) {
    return this.authorize(actor, fileId, 'editor')
  }

  requireOwner(
    actor: Actor | null,
    fileId: string,
    options?: { allowDeleted?: boolean },
  ) {
    return this.authorize(actor, fileId, 'owner', options?.allowDeleted)
  }

  private async authorize(
    actor: Actor | null,
    fileId: string,
    required: FileRole,
    allowDeleted = false,
  ) {
    const [file] = await this.db.select().from(files).where(eq(files.id, fileId))

    if (!file || (file.deletedAt && file.ownerId !== actor?.id)) {
      throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found')
    }
    if (file.deletedAt && !allowDeleted)
      throw new HttpError(410, 'FILE_DELETED', 'File is in trash')

    if (file.ownerId === actor?.id) return { file, role: 'owner' } as const
    if (required !== 'owner' && file.visibility === 'link_edit')
      return { file, role: 'editor' } as const
    if (required === 'viewer' && file.visibility === 'link_view')
      return { file, role: 'viewer' } as const

    if (!actor && (required === 'owner' || file.visibility === 'private')) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Sign in required')
    }

    throw new HttpError(403, 'FORBIDDEN', 'Insufficient file permissions')
  }
}
