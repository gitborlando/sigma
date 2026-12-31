import { isNotNull, isNull } from 'drizzle-orm'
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

export const fileVisibility = pgEnum('file_visibility', [
  'private',
  'link_view',
  'link_edit',
])

export const files = pgTable(
  'files',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull().default('Untitled'),
    visibility: fileVisibility('visibility').notNull().default('private'),
    coverAssetId: uuid('cover_asset_id'),
    coverSeq: integer('cover_seq').notNull().default(0),
    docEpoch: integer('doc_epoch').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
    editedAt: timestamp('edited_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true, precision: 3 }),
  },
  (file) => [
    index('files_owner_edited_idx')
      .on(
        file.ownerId,
        file.editedAt.desc().nullsFirst(),
        file.id.desc().nullsFirst(),
      )
      .where(isNull(file.deletedAt)),
    index('files_owner_deleted_idx')
      .on(
        file.ownerId,
        file.deletedAt.desc().nullsFirst(),
        file.id.desc().nullsFirst(),
      )
      .where(isNotNull(file.deletedAt)),
  ],
)
