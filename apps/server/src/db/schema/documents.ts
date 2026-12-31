import {
  customType,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { files } from '#server/db/schema/files'

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' })

export const fileDocuments = pgTable('file_documents', {
  fileId: uuid('file_id')
    .primaryKey()
    .references(() => files.id, { onDelete: 'cascade' }),
  snapshot: bytea('snapshot').notNull(),
  snapshotSeq: integer('snapshot_seq').notNull().default(0),
  headSeq: integer('head_seq').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true, precision: 3 })
    .notNull()
    .defaultNow(),
})

export const fileUpdates = pgTable(
  'file_updates',
  {
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    update: bytea('update').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (updates) => [primaryKey({ columns: [updates.fileId, updates.seq] })],
)
