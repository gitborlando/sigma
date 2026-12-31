import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from '#server/db/schema/auth'
import { files } from '#server/db/schema/files'

export const assetKind = pgEnum('asset_kind', ['image', 'thumbnail'])
export const assetStatus = pgEnum('asset_status', ['pending', 'ready'])

export const assets = pgTable(
  'assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: assetKind('kind').notNull(),
    objectKey: text('object_key').notNull().unique(),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull().default(0),
    status: assetStatus('status').notNull().default('pending'),
    coverSeq: integer('cover_seq').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (asset) => [
    index('assets_file_kind_status_idx').on(asset.fileId, asset.kind, asset.status),
  ],
)
