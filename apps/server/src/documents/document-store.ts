import { and, asc, eq, gt, isNull, lte } from 'drizzle-orm'
import type { Database } from '#server/db/client'
import { fileDocuments, files, fileUpdates } from '#server/db/schema/index'
import { HttpError } from '#server/shared/errors'

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

export class DocumentStore {
  private readonly db: Database

  constructor(db: Database) {
    this.db = db
  }

  async load(fileId: string) {
    // Both reads must see the same snapshot, even if compaction commits between them.
    return this.db.transaction(
      async (tx) => {
        const [document] = await tx
          .select()
          .from(fileDocuments)
          .where(eq(fileDocuments.fileId, fileId))

        if (!document)
          throw new HttpError(404, 'FILE_NOT_FOUND', 'Document not found')

        const { snapshot, snapshotSeq, headSeq } = document
        const rows = await tx
          .select({ update: fileUpdates.update })
          .from(fileUpdates)
          .where(
            and(eq(fileUpdates.fileId, fileId), gt(fileUpdates.seq, snapshotSeq)),
          )
          .orderBy(asc(fileUpdates.seq))

        return {
          snapshot,
          updates: rows.map((row) => row.update),
          snapshotSeq,
          headSeq,
        }
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    )
  }

  private async lockForAppend(tx: Transaction, fileId: string) {
    const [file] = await tx
      .select({ name: files.name, deletedAt: files.deletedAt })
      .from(files)
      .where(eq(files.id, fileId))
      .for('update')

    if (!file) throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found')
    if (file.deletedAt) throw new HttpError(410, 'FILE_DELETED', 'File is in trash')

    const [document] = await tx
      .select({ headSeq: fileDocuments.headSeq })
      .from(fileDocuments)
      .where(eq(fileDocuments.fileId, fileId))
      .for('update')

    if (!document) throw new HttpError(404, 'FILE_NOT_FOUND', 'Document not found')

    return { name: file.name, seq: document.headSeq + 1 }
  }

  async appendUpdates(
    fileId: string,
    mergedUpdate: Uint8Array,
    meta?: { name?: string },
  ) {
    return this.db.transaction(async (tx) => {
      const { name, seq } = await this.lockForAppend(tx, fileId)
      const now = new Date()

      await tx
        .insert(fileUpdates)
        .values({ fileId, seq, update: Buffer.from(mergedUpdate) })
      await tx
        .update(fileDocuments)
        .set({ headSeq: seq, updatedAt: now })
        .where(eq(fileDocuments.fileId, fileId))
      await tx
        .update(files)
        .set({ editedAt: now, name: meta?.name === name ? undefined : meta?.name })
        .where(and(eq(files.id, fileId), isNull(files.deletedAt)))

      return { seq, editedAt: now.toISOString() }
    })
  }

  async compact(fileId: string, expectedSeq: number, fullSnapshot: Uint8Array) {
    await this.db.transaction(async (tx) => {
      const [document] = await tx
        .select({ head: fileDocuments.headSeq, snapshot: fileDocuments.snapshotSeq })
        .from(fileDocuments)
        .where(eq(fileDocuments.fileId, fileId))
        .for('update')

      if (!document) throw new HttpError(404, 'FILE_NOT_FOUND', 'Document not found')
      if (expectedSeq < document.snapshot) return
      if (expectedSeq > document.head)
        throw new HttpError(409, 'INVALID_SEQUENCE', 'Snapshot ahead of document')

      await tx
        .update(fileDocuments)
        .set({
          snapshot: Buffer.from(fullSnapshot),
          snapshotSeq: expectedSeq,
          updatedAt: new Date(),
        })
        .where(eq(fileDocuments.fileId, fileId))
      await tx
        .delete(fileUpdates)
        .where(
          and(eq(fileUpdates.fileId, fileId), lte(fileUpdates.seq, expectedSeq)),
        )
    })
  }
}
