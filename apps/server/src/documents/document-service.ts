import { DOC_MAP_KEY } from '@sigma/doc-core'
import type * as Y from 'yjs'
import type { Actor } from '#server/auth/index'
import type { CollabServer } from '#server/collab/server'
import type { FileAccess } from '#server/files/file-access'
import { HttpError } from '#server/shared/errors'

export class DocumentService {
  private readonly access: FileAccess
  private readonly collab: CollabServer

  constructor(access: FileAccess, collab: CollabServer) {
    this.access = access
    this.collab = collab
  }

  async mutate(
    actor: Actor | null,
    fileId: string,
    mutator: (document: Y.Doc) => void,
  ) {
    const { file, role } = await this.access.requireEdit(actor, fileId)
    const { hocuspocus, persistence } = this.collab
    const direct = await hocuspocus.openDirectConnection(file.id, {
      actor,
      fileId: file.id,
      role,
    })
    try {
      if (persistence.room(file.id)?.corrupted)
        throw new HttpError(
          409,
          'DOCUMENT_CORRUPTED',
          'Document structure is corrupted',
        )
      await direct.transact(mutator)
      const seq = await persistence.flush(file.id)
      return seq
    } finally {
      await direct.disconnect()
    }
  }

  rename(actor: Actor | null, fileId: string, name: string) {
    return this.mutate(actor, fileId, (document) => {
      document.getMap<Y.Map<string>>(DOC_MAP_KEY).get('meta')!.set('name', name)
    })
  }
}
